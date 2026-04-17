import { createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../axios/Axios";
import { 
  type UploadSessionState, 
  type FileProgress, 
  type FormatConfig,
  type UploadPhase
} from "../../types/upload.types";
import { extOf } from "../../utils/uploadUtils";
import { ResumableUploadEngine } from "../../services/ResumableUploadEngine";
import { calculateOverallProgress } from "../../utils/uploadProgress";
import {
  deriveRehydratedLoaded,
  normalizeAssetUploadStatus,
  PROCESSING_LIKE_ASSET_STATUSES,
  resolveUploadFileError,
} from "../../utils/uploadState";
import { initSession, setSessionState, clearSession, handoffSessionToCatalog } from "./uploadSlice";
import { setPendingCatalogAction } from "./catalogUiSlice";
import { type RootState } from "../store";
import { type UploadAssetStateResponse, type UploadCompleteResponse } from "../../types/api.types";

import { 
  handleUploadSSEEvent, 
  syncUploadTasks 
} from "../../services/UploadSSEHandler";

// --- Non-Serializable State (Lives outside Redux) ---
const controllers = new Map<string, Map<string, AbortController>>();
const inFlight = new Map<string, Promise<void>>();
const lastProgressSync: Record<string, number> = {};

// --- Public Helper Functions ---

export { handleUploadSSEEvent, syncUploadTasks };

export const isSessionUploading = (sessionId: string | undefined) => {
  return inFlight.has(sessionId || "");
};

interface UploadInstruction {
  upload_id: string;
  filename: string;
  file_format: string;
  upload_url: string;
  upload_type: string;
  resume_offset?: number;
  already_completed?: boolean;
}

// GCS uploads go directly to GCS (not through our server), and GCS supports HTTP/2
// multiplexing, so we're not bound by the browser's per-domain TCP connection limit.
const MAX_PARALLEL_FILES = 6;

// --- Helper: Throttled State Updates ---
const throttledSetFileProgress = (
  dispatch: any,
  sessionId: string,
  filename: string,
  patch: Partial<FileProgress>,
  getState: () => RootState
) => {
  const now = Date.now();
  if (now - (lastProgressSync[sessionId] || 0) < 500) return;
  lastProgressSync[sessionId] = now;

  const state = getState().upload.sessions[sessionId];
  if (!state) return;

  const updated = state.fileProgresses.map(fp =>
    fp.filename === filename ? { ...fp, ...patch } : fp
  );
  const uploadPct = calculateOverallProgress(updated);
  dispatch(setSessionState({ sessionId, patch: { fileProgresses: updated, uploadPct } }));
};

const setFileProgress = (
  dispatch: any, 
  sessionId: string, 
  filename: string, 
  patch: Partial<FileProgress>,
  getState: () => RootState
) => {
  const state = getState().upload.sessions[sessionId];
  if (!state) return;

  const updated = state.fileProgresses.map(fp =>
    fp.filename === filename ? { ...fp, ...patch } : fp
  );
  const uploadPct = calculateOverallProgress(updated);
  dispatch(setSessionState({ sessionId, patch: { fileProgresses: updated, uploadPct } }));
};

const setAssetProgressState = (
  dispatch: any,
  sessionId: string,
  assetId: string,
  patch: Partial<FileProgress>,
  getState: () => RootState
) => {
  const state = getState().upload.sessions[sessionId];
  if (!state) return;

  const updated = state.fileProgresses.map((fp) =>
    fp.assetId === assetId ? { ...fp, ...patch } : fp
  );
  const uploadPct = calculateOverallProgress(updated);
  dispatch(setSessionState({ sessionId, patch: { fileProgresses: updated, uploadPct } }));
};

// --- Internal: Single File Upload Logic ---
const uploadSingleFile = async (
  dispatch: any,
  getState: () => RootState,
  sessionId: string,
  file: File,
  instr: UploadInstruction,
) => {
  console.log(`[uploadSingleFile] Starting upload for ${file.name}`, instr);
  const state = getState().upload.sessions[sessionId];
  const fp = state?.fileProgresses.find(f => f.filename === file.name);
  if (!fp) {
    console.error(`[uploadSingleFile] Could not find progress state for ${file.name}`);
    return;
  }

  const isPrimary = fp.isPrimary || false;

  if (instr.already_completed) {
    console.log(`[uploadSingleFile] ${file.name} already completed`);
    setFileProgress(dispatch, sessionId, file.name, { status: "completed", loaded: fp.size }, getState);
    return;
  }

  const fileController = new AbortController();
  if (!controllers.has(sessionId)) controllers.set(sessionId, new Map());
  controllers.get(sessionId)!.set(file.name, fileController);

  setFileProgress(dispatch, sessionId, file.name, { status: "uploading", isPrimary }, getState);

  const engine = new ResumableUploadEngine(file, instr.upload_url, {
    signal: fileController.signal,
    resumeOffset: instr.resume_offset || 0,
    onProgress: (loaded) => {
      // Raw GCS bytes — no weighting. Display % computed at render time.
      throttledSetFileProgress(dispatch, sessionId, file.name, { loaded }, getState);
    },
  });

  try {
    await engine.run();
    console.log(`[uploadSingleFile] Engine finished for ${file.name}`);

    const res = await api.post<UploadCompleteResponse>(
      `/uploads/${instr.upload_id}/complete`,
      {},
      { signal: fileController.signal },
    );
    console.log(`[uploadSingleFile] Complete call finished for ${file.name}`, res.data);

    // RACE CONDITION GUARD
    const currentStatus = getState().upload.sessions[sessionId]?.fileProgresses.find(f => f.filename === file.name)?.status;
    if (["failed", "action_required", "completed", "skipped", "cancelled"].includes(currentStatus || "")) {
      // Already terminal from SSE
    } else if (res.data.asset_status === "failed") {
      setFileProgress(dispatch, sessionId, file.name, {
        status: "failed",
        error: resolveUploadFileError({
          metadata: {
            error_message: res.data.failure_message,
            validation_error: res.data.failure_code,
          },
          fallback: "Validation failed",
        }),
        loaded: fp.size,
      }, getState);
    } else if (res.data.asset_status === "action_required") {
      const errorMessage = resolveUploadFileError({
        blockingIssues: res.data.blocking_issues,
        metadata: {
          error_message: res.data.failure_message,
          validation_error: res.data.failure_code,
        },
        fallback: "User action required",
      });
      setFileProgress(dispatch, sessionId, file.name, {
        status: "action_required",
        error: errorMessage,
        loaded: fp.size,
      }, getState);
    } else {
      const assetReady = res.data.asset_status === "ready";
      if (isPrimary && !assetReady) {
        // Upload done — set loaded to full size (raw bytes). Display % comes from task progress.
        setFileProgress(dispatch, sessionId, file.name, {
          status: "processing",
          loaded: fp.size,
        }, getState);
      } else {
        setFileProgress(dispatch, sessionId, file.name, { status: "completed", loaded: fp.size }, getState);
      }
    }
  } catch (err) {
    console.error(`[uploadSingleFile] Error uploading ${file.name}`, err);
    throw err;
  } finally {
    controllers.get(sessionId)?.delete(file.name);
  }
};

const resolveUploadPhase = (dispatch: any, getState: () => RootState, sessionId: string, onFilesUploaded: () => void) => {
  const state = getState().upload.sessions[sessionId];
  if (!state || state.localPhase === "canceled") return;

  const fps = state.fileProgresses;
  const cancelledCount = fps.filter(f => f.status === "cancelled").length;
  const allDone = fps.length > 0 && fps.every(f =>
    ["completed", "cancelled", "failed", "action_required", "processing"].includes(f.status)
  );

  console.log(`[resolveUploadPhase] allDone=${allDone}`, fps.map(f => `${f.filename}:${f.status}`));

  if (!allDone) return;

  if (cancelledCount === fps.length) {
    const duration = state.startTime ? Date.now() - state.startTime : null;
    dispatch(setSessionState({ sessionId, patch: { localPhase: "canceled", duration } }));
    return;
  }

  dispatch(setSessionState({ sessionId, patch: { localPhase: "processing" } }));
  onFilesUploaded();
};

// --- Public Async Thunks ---

export const startUpload = createAsyncThunk(
  "upload/start",
  async (
    payload: {
      sessionId: string;
      files: File[];
      primaryExt: string;
      selectedFormat: string;
      supportedFormats: Record<string, FormatConfig>;
      preflightGroups: any[]; // Authoritative grouping from backend
      onFilesUploaded: () => void;
    },
    { dispatch, getState }
  ) => {
    const { sessionId, files, primaryExt, selectedFormat, supportedFormats, preflightGroups, onFilesUploaded } = payload;
    console.log("[startUpload] Payload received", {
      sessionId,
      fileCount: files.length,
      groupCount: preflightGroups?.length,
      selectedFormat
    });

    const state = (getState() as RootState).upload.sessions[sessionId];

    if (inFlight.has(sessionId)) {
      console.warn("[startUpload] Session already in flight, ignoring");
      return;
    }

    // Initialize/reset session state (uses initSession to create if not exists)
    dispatch(initSession({
      sessionId,
      patch: {
        uploadPct: 0,
        processingPct: 0,
        taskProgresses: {},
        taskStatuses: {},
        taskMeta: {},
        fileProgresses: [],
        assetIds: [],
        errorMessage: null,
        errorCode: null,
        errorDetails: null,
        localPhase: "preparing",
        primaryExt,
        selectedFormat,
        startTime: Date.now(),
        duration: null,
      }
    }));
    delete lastProgressSync[sessionId];

    const runUpload = async () => {
      try {
        const cfg = supportedFormats[selectedFormat];
        const primaryExts = [cfg?.primaryExt, ...(cfg?.alternatePrimaryExts || [])].map(e => e?.toLowerCase());
        const compoundExts = cfg?.compound || [];

        console.log("[startUpload] Starting runUpload with config", { primaryExts, compoundExts });

        // 🚀 Use authoritative preflightGroups from backend instead of re-calculating locally
        const allInstructions: Array<{
          file: File;
          instruction: UploadInstruction;
          assetId: string;
          isPrimary: boolean;
        }> = [];

        for (const group of preflightGroups) {
          if (!group.is_complete) {
            console.warn(`[startUpload] Skipping incomplete group ${group.stem}`);
            continue;
          }

          // Find the actual File objects that belong to this backend-defined group
          const groupFiles = files.filter(f => group.files.includes(f.name));
          if (groupFiles.length === 0) {
            console.warn(`[startUpload] No File objects found for group ${group.stem}`);
            continue;
          }

          console.log(`[startUpload] Initializing asset for group ${group.stem}`, groupFiles.map(f => f.name));

          const assetName = group.name || group.stem;
          const filesMeta = groupFiles.map(f => ({
            filename: f.name,
            size_bytes: f.size,
          }));

          const initRes = await api.post<{ asset_id: string; files: UploadInstruction[] }>(
            "/uploads/init",
            { session_id: sessionId, name: assetName, files: filesMeta, ingestion_type: selectedFormat },
          );

          const newAssetId = initRes.data.asset_id;
          console.log(`[startUpload] Asset initialized: ${newAssetId} for group ${group.stem}`);

          const currentAssetIds = (getState() as RootState).upload.sessions[sessionId]?.assetIds ?? [];
          if (!currentAssetIds.includes(newAssetId)) {
            dispatch(setSessionState({ sessionId, patch: { assetIds: [...currentAssetIds, newAssetId] } }));
          }

          initRes.data.files.forEach((instr, idx) => {
            const file = groupFiles[idx];
            const ext = extOf(file.name, compoundExts);
            let isPrimary = true;
            if (selectedFormat.includes("shapefile")) {
              isPrimary = ext === ".shp";
            } else if (cfg && !primaryExts.includes(ext)) {
              isPrimary = false;
            }
            allInstructions.push({ file, instruction: instr, assetId: newAssetId, isPrimary });
          });
        }

        const initialProgresses: FileProgress[] = allInstructions.map(
          ({ file, instruction: instr, assetId, isPrimary }) => ({
            filename: file.name,
            size: file.size,
            loaded: instr.resume_offset || 0, // raw GCS bytes
            status: "pending" as const,
            uploadId: instr.upload_id,
            assetId,
            isResumed: (instr.resume_offset != null && instr.resume_offset > 0),
            isPrimary,
            file_format: (instr.file_format as any) || "raw",
          }),
        );
        console.log("[startUpload] Setting initial progress state", initialProgresses.length);
        dispatch(setSessionState({ sessionId, patch: { fileProgresses: initialProgresses, localPhase: "uploading" } }));

        const fileToInstructionMap = new Map(allInstructions.map(({ file, instruction }) => [file.name, instruction]));
        const fileConcurrency = Math.min(files.length, MAX_PARALLEL_FILES);
        const pool = [...files];

        console.log(`[startUpload] Starting ${fileConcurrency} concurrent upload workers for ${pool.length} files`);

        const workers = Array.from({ length: fileConcurrency }, async () => {
          while (pool.length > 0) {
            const file = pool.shift()!;
            const instr = fileToInstructionMap.get(file.name);
            if (!instr) continue;
            try {
              if (controllers.get(sessionId)?.get(file.name)?.signal.aborted) {
                throw new Error("canceled");
              }
              await uploadSingleFile(dispatch, getState as any, sessionId, file, instr);
            } catch (err: any) {
              const isCancel = err.name === "CanceledError" || err.message === "canceled";
              setFileProgress(dispatch, sessionId, file.name, isCancel
                ? { status: "cancelled", error: "Canceled" }
                : { status: "failed", error: err.message || "Failed" },
                getState as any
              );
            }
          }
        });

        await Promise.all(workers);
        console.log("[startUpload] All workers finished");
        resolveUploadPhase(dispatch, getState as any, sessionId, onFilesUploaded);

      } catch (err: any) {
        console.error("[startUpload] runUpload caught error", err);
        const detail = err?.response?.data?.detail;
        const errorCode = typeof detail === "object" ? detail.code : null;
        const errorMessage = typeof detail === "object" ? detail.message : (typeof detail === "string" ? detail : "Upload failed");
        dispatch(setSessionState({ sessionId, patch: { localPhase: "failed", errorCode, errorMessage, errorDetails: detail } }));
      } finally {
        inFlight.delete(sessionId);
      }
    };

    const promise = runUpload();
    inFlight.set(sessionId, promise);
    return promise;
  }
);

export const cancelUpload = createAsyncThunk(
  "upload/cancel",
  async (payload: { sessionId: string; assetIds?: string[] }, { dispatch, getState }) => {
    const { sessionId, assetIds } = payload;
    const state = (getState() as RootState).upload.sessions[sessionId];
    if (!state || ["canceled", "failed", "done", "partial_success", "action_required"].includes(state.localPhase)) return;

    const sessionControllers = controllers.get(sessionId);

    // Determine which assets to cancel — subset or all
    const targetIds = assetIds && assetIds.length > 0
      ? new Set(assetIds)
      : new Set(state.fileProgresses.map(fp => fp.assetId).filter(Boolean) as string[]);

    const isFullCancel = !assetIds || assetIds.length === 0;

    const assetCancelRequests = new Map<string, string>();
    for (const fp of state.fileProgresses) {
      if (!fp.assetId || !targetIds.has(fp.assetId)) continue;
      sessionControllers?.get(fp.filename)?.abort();
      if (fp.uploadId && !assetCancelRequests.has(fp.assetId)) {
        assetCancelRequests.set(fp.assetId, fp.uploadId);
      }
    }

    for (const uploadId of assetCancelRequests.values()) {
      try { await api.delete(`/uploads/${uploadId}`); } catch (e) {}
    }

    if (isFullCancel) {
      controllers.delete(sessionId);
      const cancelledProgresses = state.fileProgresses.map(fp => ({ ...fp, status: "cancelled" as const, error: "Cancelled by user" }));
      dispatch(setSessionState({ sessionId, patch: { fileProgresses: cancelledProgresses, localPhase: "canceled" } }));
    } else {
      targetIds.forEach(assetId =>
        setAssetProgressState(dispatch, sessionId, assetId,
          { status: "cancelled", error: "Cancelled by user", loaded: 0 }, getState as any)
      );
      resolveUploadPhase(dispatch, getState as any, sessionId, () => {});
    }
  }
);

export const clearUploadSession = createAsyncThunk(
  "upload/clear",
  async (sessionId: string, { dispatch, getState }) => {
    const session = (getState() as RootState).upload.sessions[sessionId];
    const isActive = session && !["done", "partial_success", "failed", "canceled", "action_required"].includes(session.localPhase);
    if (isActive) dispatch(cancelUpload({ sessionId }));
    inFlight.delete(sessionId);
    controllers.delete(sessionId);
    delete lastProgressSync[sessionId];
    dispatch(clearSession(sessionId));
  }
);

export const rehydrateUploadSession = createAsyncThunk(
  "upload/rehydrate",
  async (sessionId: string, { dispatch, getState }) => {
    const state = (getState() as RootState).upload.sessions[sessionId];
    // If we already have a phase other than idle, we are already hydrated
    if (state && state.localPhase !== "idle") return;

    try {
      const { data } = await api.get<UploadAssetStateResponse>("/uploads/assets-state", {
        params: { session_id: sessionId }
      });

      if (!data.assets || data.assets.length === 0) return;

      // 🚀 MVP Rule: Only re-hydrate if there is ACTIVE work (processing or action_required).
      // We ignore READY or FAILED assets because the user already sees them in the catalog 
      // or has already been notified. We want a clean "Idle" panel after a refresh.
      const activeAssets = data.assets.filter((a) => {
        const meta = a.metadata || {};
        const isCatalogResume = meta.catalog_handoff_complete === true;
        if (isCatalogResume) return false;
        return (
          a.status === "action_required" ||
          PROCESSING_LIKE_ASSET_STATUSES.has(a.status)
        );
      });

      if (activeAssets.length === 0) return;

      // Map assets back to file progresses
      const fileProgresses: FileProgress[] = [];
      const assetIds: string[] = [];
      let lastFormat: string | null = null;

      activeAssets.forEach(asset => {
        assetIds.push(asset.asset_id);
        const meta = asset.metadata || {};
        const normalizedStatus = normalizeAssetUploadStatus(asset.status, "processing");
        lastFormat = meta.ingestion_type || lastFormat;
        fileProgresses.push({
          filename: asset.asset_name || meta.original_filename || meta.source_filename || asset.asset_id,
          size: meta.total_size || 0,
          loaded: deriveRehydratedLoaded(asset.status, meta.total_size || 0),
          status: normalizedStatus,
          assetId: asset.asset_id,
          error: meta.error_message || meta.validation_error,
          isPrimary: normalizedStatus === "processing",
          isResumed: true,
          file_format: meta.ingestion_type || "raw",
        });
      });

      // Determine starting phase based on active assets found
      let phase: UploadPhase = "processing";
      const anyAction = fileProgresses.some(f => f.status === "action_required");
      const anyUploading = fileProgresses.some(f => f.status === "pending" || f.status === "uploading");
      if (anyAction) phase = "action_required";
      else if (anyUploading) phase = "uploading";

      dispatch(initSession({
        sessionId,
        patch: {
          localPhase: phase,
          fileProgresses,
          assetIds,
          selectedFormat: lastFormat,
          processingPct: 0,
          uploadPct: calculateOverallProgress(fileProgresses),
        }
      }));

      // Immediately sync task state so preprocessing progress is correct on refresh
      // (avoids the 15s safety-polling delay that would otherwise leave progress stuck at 70%)
      try {
        const tasksRes = await api.get("/tasks", {
          params: { session_id: sessionId, is_toolcall: false },
        });
        dispatch(syncUploadTasks(sessionId, tasksRes.data) as any);
      } catch {
        // Non-fatal — safety polling will catch up at 15s interval
      }

    } catch (err) {
      console.warn("[Upload] Failed to rehydrate session:", err);
    }
  }
);
export const assignCrs = createAsyncThunk(
  "upload/assignCrs",
  async (payload: { sessionId: string; assetId: string; crs: string }, { dispatch }) => {
    const { sessionId, assetId, crs } = payload;
    try {
      dispatch(setPendingCatalogAction({ sessionId, assetId, action: "assign_crs" }));
      dispatch(handoffSessionToCatalog(sessionId));
      await api.patch("/files/assign-crs", { asset_id: assetId, crs }, { params: { session_id: sessionId } });
    } catch (err) {
      dispatch(setPendingCatalogAction({ sessionId, assetId, action: null }));
      throw err;
    }
  }
);

export const renameAsset = createAsyncThunk(
  "upload/rename",
  async (payload: { sessionId: string; assetId: string; name: string }, { dispatch }) => {
    const { sessionId, assetId, name } = payload;
    try {
      dispatch(setPendingCatalogAction({ sessionId, assetId, action: "renaming" }));
      await api.patch("/files/rename", { asset_id: assetId, name }, { params: { session_id: sessionId } });
      dispatch(setPendingCatalogAction({ sessionId, assetId, action: null }));
    } catch (err) {
      dispatch(setPendingCatalogAction({ sessionId, assetId, action: null }));
      throw err;
    }
  }
);
