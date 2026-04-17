/**
 * Upload SSE Logic — Pure Redux Actions
 * Handles real-time events from TASK_STATE and ASSET_UPDATED streams.
 */

import { SSEEventType } from "../constants/sseEvents";
import type { UploadSessionState, FileProgress } from "../types/upload.types";
import { getTaskMetadata, getTaskProgress } from "../utils/taskUtils";
import { calculateOverallProgress, calculateProcessingProgressPerAsset, resolveSessionPhase } from "../utils/uploadProgress";
import { normalizeAssetUploadStatus, resolveUploadFileError } from "../utils/uploadState";
import { setSessionState } from "../redux/slices/uploadSlice";
import { setPendingCatalogAction } from "../redux/slices/catalogUiSlice";
import type { RootState } from "../redux/store";

// --- Internal Helper: Task Normalization ---
const normalizeTask = (task: any) => {
  const progress = getTaskProgress(task);
  const taskName = task.name;

  return {
    taskId: task.task_id || task.id,
    taskName,
    status: task.status,
    progress,
    phaseProgress: progress,
    assetId: getTaskMetadata(task, "asset_id"),
    isProcessingTask: taskName === "preprocess_asset",
  };
};

// --- Internal Helper: Apply Preprocess Task Result to File ---
const applyPreprocessToFile = (fp: FileProgress, normalizedTask: any, rawTask: any): FileProgress => {
  if (!fp.isPrimary) return fp;
  const { status } = normalizedTask;

  if (status === "SUCCESS") {
    return { ...fp, status: "completed" as const, loaded: fp.size };
  }

  if (["FAILURE", "CANCELLED"].includes(status)) {
    return {
      ...fp,
      status: "failed" as const,
      error: resolveUploadFileError({ task: rawTask, existingError: fp.error, fallback: "Processing failed" }),
      loaded: fp.size,
    };
  }

  // Task running — update status only. loaded stays as raw bytes (full size = upload done).
  // Task progress is stored separately in taskProgresses and used at render time.
  return { ...fp, status: "processing" as const };
};

// --- Public Thunks ---

/**
 * Handle a single SSE event (ASSET_UPDATED or TASK_STATE)
 */
export const handleUploadSSEEvent = (sessionId: string, event: { event_type: string; data: any }) =>
  (dispatch: any, getState: () => RootState) => {
    const state = getState().upload.sessions[sessionId];
    if (!state) return;

    if (event.event_type === SSEEventType.ASSET_UPDATED) {
      dispatch(updateFileProgressFromAsset(sessionId, event.data));
    } else if (event.event_type === SSEEventType.TASK_STATE) {
      dispatch(updateFileProgressFromTask(sessionId, event.data));
    }
  };

/**
 * Sync multiple tasks (used during initial page load or polling fallback)
 */
export const syncUploadTasks = (sessionId: string, tasks: any[]) =>
  (dispatch: any, getState: () => RootState) => {
    const state = getState().upload.sessions[sessionId];
    if (!state || !["processing", "action_required", "uploading"].includes(state.localPhase)) return;

    const fileProgresses = state.fileProgresses || [];
    const activeAssetIds = new Set(fileProgresses.map(fp => fp.assetId).filter(Boolean) as string[]);

    let updatedFiles = [...fileProgresses];
    let newTaskProgresses = { ...state.taskProgresses };
    let newTaskStatuses = { ...state.taskStatuses };
    let newTaskMeta = { ...state.taskMeta };

    tasks.forEach(task => {
      const normalized = normalizeTask(task);
      if (!normalized.isProcessingTask) return;
      if (!normalized.assetId || !activeAssetIds.has(normalized.assetId)) return;

      updatedFiles = updatedFiles.map(fp =>
        fp.assetId === normalized.assetId ? applyPreprocessToFile(fp, normalized, task) : fp
      );

      // Math.max prevents stale polling events from regressing progress
      newTaskProgresses[normalized.taskId] = Math.max(
        newTaskProgresses[normalized.taskId] ?? 0,
        normalized.phaseProgress ?? normalized.progress ?? 0,
      );
      newTaskStatuses[normalized.taskId] = normalized.status;
      newTaskMeta[normalized.taskId] = { assetId: normalized.assetId, name: normalized.taskName };
    });

    const uploadPct = calculateOverallProgress(updatedFiles);
    const processingPct = calculateProcessingProgressPerAsset(updatedFiles, newTaskProgresses, newTaskStatuses, newTaskMeta);
    const newPhase = resolveSessionPhase(updatedFiles, state.localPhase);
    const durationPatch = ["done", "failed", "partial_success", "action_required"].includes(newPhase) && !state.duration && state.startTime
      ? { duration: Date.now() - state.startTime }
      : {};

    dispatch(setSessionState({
      sessionId,
      patch: {
        fileProgresses: updatedFiles,
        taskProgresses: newTaskProgresses,
        taskStatuses: newTaskStatuses,
        taskMeta: newTaskMeta,
        uploadPct,
        processingPct,
        localPhase: newPhase,
        ...durationPatch,
      },
    }));
  };

// --- Private Internal Thunks ---

const updateFileProgressFromAsset = (sessionId: string, asset: any) =>
  (dispatch: any, getState: () => RootState) => {
    const state = getState().upload.sessions[sessionId];
    if (!state) return;

    const assetId = asset.asset_id || asset.id;
    const pendingAction = getState().catalogUi.sessions[sessionId]?.pendingActions?.[assetId];
    if (pendingAction) {
      dispatch(setPendingCatalogAction({ sessionId, assetId, action: null }));
    }

    const fileProgresses = state.fileProgresses || [];
    if (!fileProgresses.some(fp => fp.assetId === assetId)) return;

    const updatedFiles = fileProgresses.map(fp => {
      if (fp.assetId !== assetId) return fp;

      const normalizedStatus = normalizeAssetUploadStatus(asset.status, fp.status);

      if (normalizedStatus === "failed") {
        return { ...fp, status: "failed" as const, error: resolveUploadFileError({ asset, existingError: fp.error }), loaded: fp.size };
      }
      if (normalizedStatus === "action_required") {
        return {
          ...fp,
          status: "action_required" as const,
          error: resolveUploadFileError({ asset, existingError: fp.error, fallback: "Action required" }),
          loaded: fp.size,
        };
      }
      if (normalizedStatus === "completed") {
        return { ...fp, status: "completed" as const, loaded: fp.size };
      }
      if (normalizedStatus === "processing") {
        if (!fp.isPrimary) return fp;
        return {
          ...fp,
          status: "processing" as const,
          loaded: fp.size,
          error: undefined,
        };
      }
      return fp;
    });

    const uploadPct = calculateOverallProgress(updatedFiles);
    const processingPct = calculateProcessingProgressPerAsset(updatedFiles, state.taskProgresses, state.taskStatuses, state.taskMeta || {});
    const newPhase = resolveSessionPhase(updatedFiles, state.localPhase);
    const durationPatch = ["done", "failed", "partial_success", "action_required"].includes(newPhase) && !state.duration && state.startTime
      ? { duration: Date.now() - state.startTime }
      : {};

    dispatch(setSessionState({
      sessionId,
      patch: { fileProgresses: updatedFiles, uploadPct, processingPct, localPhase: newPhase, ...durationPatch },
    }));
  };

const updateFileProgressFromTask = (sessionId: string, task: any) =>
  (dispatch: any, getState: () => RootState) => {
    const state = getState().upload.sessions[sessionId];
    if (!state) return;

    const normalized = normalizeTask(task);
    if (!normalized.isProcessingTask) return;
    if (!["uploading", "processing", "action_required"].includes(state.localPhase)) return;
    const { taskId, assetId } = normalized;
    if (!assetId) return;

    const fileProgresses = state.fileProgresses || [];
    if (!fileProgresses.some(fp => fp.assetId === assetId)) return;

    const updatedFiles = fileProgresses.map(fp =>
      fp.assetId === assetId ? applyPreprocessToFile(fp, normalized, task) : fp
    );

    // Math.max prevents stale polling events from regressing progress
    const newTaskProgresses = {
      ...state.taskProgresses,
      [taskId]: Math.max(state.taskProgresses[taskId] ?? 0, normalized.phaseProgress ?? normalized.progress ?? 0),
    };
    const newTaskStatuses = { ...state.taskStatuses, [taskId]: normalized.status };
    const newTaskMeta = { ...state.taskMeta, [taskId]: { assetId, name: normalized.taskName } };

    const uploadPct = calculateOverallProgress(updatedFiles);
    const processingPct = calculateProcessingProgressPerAsset(updatedFiles, newTaskProgresses, newTaskStatuses, newTaskMeta);
    const newPhase = resolveSessionPhase(updatedFiles, state.localPhase);
    const durationPatch = ["done", "failed", "partial_success", "action_required"].includes(newPhase) && !state.duration && state.startTime
      ? { duration: Date.now() - state.startTime }
      : {};

    dispatch(setSessionState({
      sessionId,
      patch: {
        fileProgresses: updatedFiles,
        taskProgresses: newTaskProgresses,
        taskStatuses: newTaskStatuses,
        taskMeta: newTaskMeta,
        uploadPct,
        processingPct,
        localPhase: newPhase,
        ...durationPatch,
      },
    }));
  };
