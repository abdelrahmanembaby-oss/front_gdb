/**
 * Upload orchestrator — coordinates init, file upload, completion, and cancellation.
 *
 * Phase transitions → useDerivedUploadPhase (derives from server asset state via React Query)
 * SSE event handling → UploadSSEHandler
 * All progress state → Redux (no local progress Map)
 *
 * Redux only owns local wire state (localPhase: idle/preparing/uploading/uploading_complete/canceled/failed).
 * Server-driven phases (processing/done/failed/action_required/partial_success) are derived, not stored.
 */

import api from "../axios/Axios";
import { type UploadSessionState, type FileProgress, type FormatConfig } from "../types/upload.types";
import { rawBasename, extOf } from "../utils/uploadUtils";
import { ResumableUploadEngine } from "./ResumableUploadEngine";
import type { UploadCompleteResponse } from "../types/api.types";
import { UploadProgressCalculator, UPLOAD_WEIGHT } from "../utils/uploadProgress";
import { UploadSSEHandler } from "./UploadSSEHandler";
import store from "../redux/store";
import { setSessionState, clearSession } from "../redux/slices/uploadSlice";

interface UploadInstruction {
  upload_id: string;
  filename: string;
  file_format: string;
  upload_url: string;
  upload_type: string;
  resume_offset?: number;
  already_completed?: boolean;
}

export class UploadTaskManager {
  private static _instance: UploadTaskManager;
  private static readonly MAX_PARALLEL_FILES = 4;

  static get instance() {
    if (!this._instance) this._instance = new UploadTaskManager();
    return this._instance;
  }

  // Network-layer state — no progress data stored here (lives in Redux)
  private inFlight = new Map<string, Promise<void>>();
  private controllers = new Map<string, Map<string, AbortController>>();
  private _lastProgressSync: Record<string, number> = {};

  // SSE event handler
  private sseHandler: UploadSSEHandler;

  constructor() {
    this.sseHandler = new UploadSSEHandler(
      this.getState.bind(this),
      this.setState.bind(this),
      this.setFileProgress.bind(this),
    );
  }

  private defaultState: UploadSessionState = {
    localPhase: "idle",
    assetIds: [],
    uploadPct: 0,
    processingPct: 0,
    processingTasks: [],
    taskProgresses: {},
    taskStatuses: {},
    taskMeta: {},
    selectedFormat: null,
    primaryExt: null,
    fileProgresses: [],
    startTime: null,
    duration: null,
  };

  getState(sessionId: string): UploadSessionState {
    return store.getState().upload.sessions[sessionId] ?? { ...this.defaultState };
  }

  isUploading(sessionId: string | undefined): boolean {
    if (!sessionId) return false;
    return this.inFlight.has(sessionId);
  }

  private setState(sessionId: string, patch: Partial<UploadSessionState>) {
    store.dispatch(setSessionState({ sessionId, patch }));
  }

  private setFileProgress(sessionId: string, filename: string, patch: Partial<FileProgress>) {
    const state = this.getState(sessionId);
    const updated = state.fileProgresses.map(fp =>
      fp.filename === filename ? { ...fp, ...patch } : fp
    );
    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updated);
    this.setState(sessionId, { fileProgresses: updated, uploadPct });
  }

  private throttledSetFileProgress(sessionId: string, filename: string, patch: Partial<FileProgress>) {
    const now = Date.now();
    if (now - (this._lastProgressSync[sessionId] || 0) < 500) return;
    this._lastProgressSync[sessionId] = now;
    this.setFileProgress(sessionId, filename, patch);
  }

  private setAssetProgressState(
    sessionId: string,
    assetId: string,
    patch: Partial<FileProgress>,
  ) {
    const state = this.getState(sessionId);
    const updated = state.fileProgresses.map((fp) =>
      fp.assetId === assetId ? { ...fp, ...patch } : fp
    );
    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updated);
    this.setState(sessionId, { fileProgresses: updated, uploadPct });
  }

  // --- Delegated public methods ---

  handleSSEEvent(sessionId: string, event: { event_type: string; data: any }) {
    this.sseHandler.handleSSEEvent(sessionId, event);
  }

  syncTasks(sessionId: string, tasks: any[]) {
    this.sseHandler.syncTasks(sessionId, tasks);
  }

  // --- Session lifecycle ---

  clear(sessionId: string) {
    this.cancelSession(sessionId);
    this.inFlight.delete(sessionId);
    this.controllers.delete(sessionId);
    delete this._lastProgressSync[sessionId];
    store.dispatch(clearSession(sessionId));
  }

  // --- Upload orchestration ---

  async startUpload(
    sessionId: string,
    files: File[],
    primaryExt: string,
    selectedFormat: string,
    supportedFormats: Record<string, FormatConfig>,
    onFilesUploaded: () => void,
  ) {
    if (this.inFlight.has(sessionId)) {
      return this.inFlight.get(sessionId);
    }

    this.setState(sessionId, {
      uploadPct: 0,
      processingPct: 0,
      processingTasks: [],
      taskProgresses: {},
      taskStatuses: {},
      taskMeta: {},
      fileProgresses: [],
      assetIds: [],
      errorMessage: undefined,
      errorCode: undefined,
      errorDetails: undefined,
    });
    delete this._lastProgressSync[sessionId];

    if (!this.controllers.has(sessionId)) {
      this.controllers.set(sessionId, new Map());
    }

    this.setState(sessionId, {
      localPhase: "preparing",
      primaryExt,
      selectedFormat,
      startTime: Date.now(),
      duration: null,
    });

    const uploadPromise = this._runUpload(
      sessionId,
      files,
      selectedFormat,
      supportedFormats,
      onFilesUploaded,
    );

    this.inFlight.set(sessionId, uploadPromise);
    return uploadPromise;
  }

  private async _runUpload(
    sessionId: string,
    files: File[],
    selectedFormat: string,
    supportedFormats: Record<string, FormatConfig>,
    onFilesUploaded: () => void,
  ): Promise<void> {
    try {
      const cfg = supportedFormats[selectedFormat];
      const primaryExts = [cfg?.primaryExt, ...(cfg?.alternatePrimaryExts || [])].map(e => e?.toLowerCase());
      const compoundExts = cfg?.compound || [];

      // Group files by basename for multi-file assets (e.g. shapefiles)
      const groupsByBasename = new Map<string, { files: File[]; filenameOverrides: Map<File, string> }>();
      for (const file of files) {
        const basename = rawBasename(file.name, compoundExts);
        const key = basename.toLowerCase();
        if (!groupsByBasename.has(key)) {
          groupsByBasename.set(key, { files: [], filenameOverrides: new Map() });
        }
        groupsByBasename.get(key)!.files.push(file);
      }

      const allInstructions: Array<{
        file: File;
        instruction: UploadInstruction;
        assetId: string;
        isPrimary: boolean;
      }> = [];

      for (const [basename, group] of groupsByBasename) {
        const { files: groupFiles, filenameOverrides } = group;
        const filesMeta = groupFiles.map(f => ({
          filename: filenameOverrides.get(f) ?? f.name,
          size_bytes: f.size,
        }));

        const initRes = await api.post<{ asset_id: string; files: UploadInstruction[] }>(
          "/uploads/init",
          { session_id: sessionId, name: basename, files: filesMeta, ingestion_type: selectedFormat },
        );

        const newAssetId = initRes.data.asset_id;
        // Accumulate known asset IDs so derived phase hook can query server state
        const currentAssetIds = this.getState(sessionId).assetIds ?? [];
        if (!currentAssetIds.includes(newAssetId)) {
          this.setState(sessionId, { assetIds: [...currentAssetIds, newAssetId] });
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

      // Initialize file progress records in Redux
      const initialProgresses: FileProgress[] = allInstructions.map(
        ({ file, instruction: instr, assetId, isPrimary }) => {
          const isWeighted = isPrimary;
          let initialLoaded = instr.resume_offset || 0;
          if (isWeighted) initialLoaded = Math.round(initialLoaded * UPLOAD_WEIGHT);
          return {
            filename: file.name,
            size: file.size,
            loaded: initialLoaded,
            status: "pending" as const,
            uploadId: instr.upload_id,
            assetId,
            isResumed: (instr.resume_offset != null && instr.resume_offset > 0),
            isWeighted,
            file_format: (instr.file_format as any) || "raw",
          };
        },
      );
      this.setState(sessionId, { fileProgresses: initialProgresses, localPhase: "uploading" });

      const fileToInstructionMap = new Map(allInstructions.map(({ file, instruction }) => [file.name, instruction]));
      const fileConcurrency = Math.min(files.length, UploadTaskManager.MAX_PARALLEL_FILES);
      const pool = [...files];

      const workers = Array.from({ length: fileConcurrency }, async () => {
        while (pool.length > 0) {
          const file = pool.shift()!;
          const instr = fileToInstructionMap.get(file.name);
          if (!instr) continue;
          try {
            if (this.controllers.get(sessionId)?.get(file.name)?.signal.aborted) {
              throw new Error("canceled");
            }
            await this._uploadSingleFile(sessionId, file, instr);
          } catch (err: any) {
            const isCancel =
              err.name === "CanceledError" ||
              err.message === "canceled" ||
              err.message === "Upload canceled" ||
              err.message === "Part upload canceled";
            this.setFileProgress(sessionId, file.name, isCancel
              ? { status: "cancelled", error: "Canceled" }
              : { status: "failed", error: err.message || "Failed" }
            );
          }
        }
      });

      await Promise.all(workers);
      this._resolveUploadPhase(sessionId, onFilesUploaded);

    } catch (err: any) {
      console.error("[Upload] Critical failure:", err);
      const detail = err?.response?.data?.detail;
      const errorCode = typeof detail === "object" ? detail.code : null;
      const errorMessage =
        typeof detail === "object" ? detail.message :
        typeof detail === "string" ? detail : "Upload failed";
      this.setState(sessionId, { localPhase: "failed", errorCode, errorMessage, errorDetails: detail });
    } finally {
      this.inFlight.delete(sessionId);
    }
  }

  private async _uploadSingleFile(
    sessionId: string,
    file: File,
    instr: UploadInstruction,
  ): Promise<void> {
    const fp = this.getState(sessionId).fileProgresses.find(f => f.filename === file.name)!;
    const isWeighted = fp.isWeighted || false;

    if (instr.already_completed) {
      this.setFileProgress(sessionId, file.name, { status: "completed", loaded: fp.size });
      return;
    }

    const fileController = new AbortController();
    this.controllers.get(sessionId)?.set(file.name, fileController);
    this.setFileProgress(sessionId, file.name, { status: "uploading", isWeighted });

    const engine = new ResumableUploadEngine(file, instr.upload_url, {
      signal: fileController.signal,
      resumeOffset: instr.resume_offset || 0,
      onProgress: (loaded) => {
        const newLoaded = isWeighted ? Math.round(loaded * UPLOAD_WEIGHT) : loaded;
        this.throttledSetFileProgress(sessionId, file.name, { loaded: newLoaded });
      },
    });

    await engine.run();

    const res = await api.post<UploadCompleteResponse>(
      `/uploads/${instr.upload_id}/complete`,
      {},
      { signal: fileController.signal },
    );

    if (res.data.processing_tasks?.length) {
      const current = this.getState(sessionId).processingTasks;
      this.setState(sessionId, {
        processingTasks: Array.from(new Set([...current, ...res.data.processing_tasks])),
      });
    }

    const currentStatus = this.getState(sessionId).fileProgresses.find(f => f.filename === file.name)?.status;
    if (["failed", "action_required", "completed", "skipped", "cancelled"].includes(currentStatus || "")) {
      // 🚀 Guard: Already terminal from SSE
    } else if (res.data.asset_status === "failed") {
      this.setFileProgress(sessionId, file.name, {
        status: "failed",
        error: res.data.failure_message ?? "Validation failed",
        loaded: fp.size, // 🚀 Fill bar on failure
      });
    } else if (res.data.asset_status === "action_required") {
      const issue = res.data.blocking_issues?.[0] || null;
      const errorMessage = issue?.message || res.data.failure_message || "User action required";
      this.setFileProgress(sessionId, file.name, {
        status: "action_required",
        error: errorMessage,
        loaded: fp.size,
      });
    } else {
      const assetReady = res.data.asset_status === "ready";
      if (isWeighted && !assetReady) {
        this.setFileProgress(sessionId, file.name, { status: "processing" });
      } else {
        this.setFileProgress(sessionId, file.name, { status: "completed", loaded: fp.size });
      }
    }

    this.controllers.get(sessionId)?.delete(file.name);
  }

  private _resolveUploadPhase(sessionId: string, onFilesUploaded: () => void) {
    const state = this.getState(sessionId);

    // If user canceled, localPhase was already set to "canceled" — nothing to do
    if (state.localPhase === "canceled") return;

    const fps = state.fileProgresses;
    const cancelledCount = fps.filter(f => f.status === "cancelled").length;
    const allDone = fps.length > 0 && fps.every(f =>
      ["completed", "cancelled", "failed", "action_required", "processing"].includes(f.status)
    );

    if (!allDone) return;

    // All files cancelled — treat as canceled
    if (cancelledCount === fps.length) {
      const duration = state.startTime ? Date.now() - state.startTime : null;
      this.setState(sessionId, { localPhase: "canceled", duration });
      return;
    }

    // Bytes are done — hand off to server-state observing phase (driven by SSE)
    const duration = state.startTime ? Date.now() - state.startTime : null;
    this.setState(sessionId, { localPhase: "processing", duration });
    onFilesUploaded();
  }

  // --- Cancellation ---

  async cancelFile(sessionId: string, filename: string) {
    const sessionControllers = this.controllers.get(sessionId);
    const controller = sessionControllers?.get(filename);
    if (controller) {
      controller.abort();
      sessionControllers?.delete(filename);
    }
    const fp = this.getState(sessionId).fileProgresses.find(f => f.filename === filename);
    if (fp?.uploadId) {
      try { await api.delete(`/uploads/${fp.uploadId}`); } catch (e) {}
    }
    if (fp?.assetId) {
      this.setAssetProgressState(sessionId, fp.assetId, { status: "cancelled", error: "Canceled", loaded: 0 });
    } else if (fp) {
      this.setFileProgress(sessionId, filename, { status: "cancelled", error: "Canceled", loaded: 0 });
    }
  }

  cancelSession(sessionId: string) {
    const state = this.getState(sessionId);
    if (["uploading_complete", "canceled", "failed"].includes(state.localPhase)) return;
    const sessionControllers = this.controllers.get(sessionId);
    if (sessionControllers) {
      sessionControllers.forEach(c => c.abort());
      this.controllers.delete(sessionId);
    }
  }

  async cancelUpload(sessionId: string, files?: File[]) {
    const state = this.getState(sessionId);
    if (["canceled", "failed"].includes(state.localPhase)) return;
    const sessionControllers = this.controllers.get(sessionId);

    if (files && files.length > 0 && sessionControllers) {
      const assetCancelRequests = new Map<string, string>();
      for (const file of files) {
        const controller = sessionControllers.get(file.name);
        if (controller) {
          controller.abort();
          sessionControllers.delete(file.name);
        }
        const fp = state.fileProgresses.find(f => f.filename === file.name);
        if (fp?.assetId && fp.uploadId && !assetCancelRequests.has(fp.assetId)) {
          assetCancelRequests.set(fp.assetId, fp.uploadId);
        } else if (fp?.uploadId && !fp.assetId) {
          try { await api.delete(`/uploads/${fp.uploadId}`); } catch (e) {}
        }
      }

      for (const uploadId of assetCancelRequests.values()) {
        try { await api.delete(`/uploads/${uploadId}`); } catch (e) {}
      }

      const assetIds = new Set(
        files
          .map((file) => state.fileProgresses.find((fp) => fp.filename === file.name)?.assetId)
          .filter(Boolean) as string[]
      );
      assetIds.forEach((assetId) => {
        this.setAssetProgressState(sessionId, assetId, {
          status: "cancelled",
          error: "Cancelled by user",
          loaded: 0,
        });
      });

      for (const file of files) {
        const fp = state.fileProgresses.find(f => f.filename === file.name);
        if (!fp?.assetId) {
          this.setFileProgress(sessionId, file.name, {
            status: "cancelled",
            error: "Cancelled by user",
            loaded: 0,
          });
        }
      }
    } else {
      if (sessionControllers) {
        sessionControllers.forEach(c => c.abort());
        this.controllers.delete(sessionId);
      }

      // Group by assetId to avoid multiple backend calls for the same asset
      const assetCancelRequests = new Map<string, string>();
      const orphanUploadIds: string[] = [];

      for (const fp of state.fileProgresses) {
        if (!fp.uploadId) continue;
        if (fp.assetId) {
          if (!assetCancelRequests.has(fp.assetId)) {
            assetCancelRequests.set(fp.assetId, fp.uploadId);
          }
        } else {
          orphanUploadIds.push(fp.uploadId);
        }
      }

      // Execute all cancellations
      for (const uploadId of assetCancelRequests.values()) {
        try { await api.delete(`/uploads/${uploadId}`); } catch (e) {}
      }
      for (const uploadId of orphanUploadIds) {
        try { await api.delete(`/uploads/${uploadId}`); } catch (e) {}
      }

      const cancelledProgresses = state.fileProgresses.map(fp => ({
        ...fp,
        status: "cancelled" as const,
        error: "Cancelled by user",
      }));
      this.setState(sessionId, { fileProgresses: cancelledProgresses });
    }

    this.setState(sessionId, { localPhase: "canceled" });
  }
}
