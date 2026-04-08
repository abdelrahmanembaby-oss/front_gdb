/**
 * Upload SSE Logic — Pure Redux Actions
 * Handles real-time events from TASK_STATE and ASSET_UPDATED streams.
 */

import { SSEEventType } from "../constants/sseEvents";
import type { UploadSessionState, FileProgress } from "../types/upload.types";
import { getTaskMetadata, getTaskProgress } from "../utils/taskUtils";
import { calculateLoaded, calculateOverallProgress, calculateProcessingProgressPerAsset, resolveSessionPhase } from "../utils/uploadProgress";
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
    progress: progress,
    phaseProgress: progress,
    assetId: getTaskMetadata(task, "asset_id"),
    isProcessingTask: taskName === "preprocess_asset",
  };
};

// --- Internal Helper: Apply Preprocess to File ---
const applyPreprocessToFile = (fp: FileProgress, normalizedTask: any, rawTask: any): FileProgress => {
  if (!fp.isWeighted) return fp;
  const { status, phaseProgress } = normalizedTask;

  if (status === "SUCCESS") {
    return { ...fp, status: "completed" as const, loaded: fp.size };
  }

  if (["FAILURE", "CANCELLED"].includes(status)) {
    const errorMsg = resolveUploadFileError({
      task: rawTask,
      existingError: fp.error,
      fallback: "Processing failed",
    });
    return { ...fp, status: "failed" as const, error: errorMsg, loaded: fp.size };
  }

  const newLoaded = calculateLoaded(fp, phaseProgress ?? 0, true);
  return { ...fp, status: "processing" as const, loaded: newLoaded };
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
    if (!state || state.localPhase !== "processing") return;

    const fileProgresses = state.fileProgresses || [];
    const activeAssetIds = new Set(fileProgresses.map(fp => fp.assetId).filter(Boolean) as string[]);
    
    let updatedFiles = [...fileProgresses];
    let newTaskProgresses = { ...state.taskProgresses };
    let newTaskStatuses = { ...state.taskStatuses };
    let newTaskMeta = { ...state.taskMeta };
    let currentProcessingTasks = [...(state.processingTasks || [])];

    tasks.forEach(task => {
      const normalized = normalizeTask(task);
      if (!normalized.isProcessingTask) return;
      if (!normalized.assetId || !activeAssetIds.has(normalized.assetId)) return;

      if (normalized.isProcessingTask && !currentProcessingTasks.includes(normalized.taskId)) {
        currentProcessingTasks.push(normalized.taskId);
      }

      updatedFiles = updatedFiles.map(fp => 
        fp.assetId === normalized.assetId ? applyPreprocessToFile(fp, normalized, task) : fp
      );

      newTaskProgresses[normalized.taskId] = normalized.phaseProgress ?? normalized.progress;
      newTaskStatuses[normalized.taskId] = normalized.status;
      newTaskMeta[normalized.taskId] = { assetId: normalized.assetId, name: normalized.taskName };
    });

    const uploadPct = calculateOverallProgress(updatedFiles);
    const processingPct = calculateProcessingProgressPerAsset(
      updatedFiles, newTaskProgresses, newTaskStatuses, newTaskMeta
    );
    const newPhase = resolveSessionPhase(updatedFiles, state.localPhase);

    const terminalPhasesSyncTasks = ["done", "failed", "partial_success", "action_required"];
    const durationPatchSyncTasks = terminalPhasesSyncTasks.includes(newPhase) && !state.duration && state.startTime
      ? { duration: Date.now() - state.startTime }
      : {};

    dispatch(setSessionState({
      sessionId,
      patch: {
        fileProgresses: updatedFiles,
        taskProgresses: newTaskProgresses,
        taskStatuses: newTaskStatuses,
        taskMeta: newTaskMeta,
        processingTasks: currentProcessingTasks,
        uploadPct,
        processingPct,
        localPhase: newPhase,
        ...durationPatchSyncTasks,
      }
    }));
};

// --- Private-ish Internal Thunks (used by handleUploadSSEEvent) ---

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
        return {
          ...fp,
          status: "failed" as const,
          error: resolveUploadFileError({ asset, existingError: fp.error }),
          loaded: fp.size,
        };
      }
      if (normalizedStatus === "action_required") {
        const errorMessage = resolveUploadFileError({
          asset,
          existingError: fp.error,
          fallback: "Action required",
        });
        return { ...fp, status: "action_required" as const, error: errorMessage, loaded: fp.size };
      }
      if (normalizedStatus === "completed") {
        return { ...fp, status: "completed" as const, loaded: fp.size };
      }
      if (normalizedStatus === "processing") {
        if (!fp.isWeighted) return fp;
        return {
          ...fp,
          status: "processing" as const,
          loaded: fp.loaded,
          error: undefined,
        };
      }
      return fp;
    });

    const uploadPct = calculateOverallProgress(updatedFiles);
    const processingPct = calculateProcessingProgressPerAsset(
      updatedFiles, state.taskProgresses, state.taskStatuses, state.taskMeta || {}
    );
    const newPhase = resolveSessionPhase(updatedFiles, state.localPhase);

    const terminalPhases = ["done", "failed", "partial_success", "action_required"];
    const durationPatch = terminalPhases.includes(newPhase) && !state.duration && state.startTime
      ? { duration: Date.now() - state.startTime }
      : {};

    dispatch(setSessionState({
      sessionId,
      patch: { fileProgresses: updatedFiles, uploadPct, processingPct, localPhase: newPhase, ...durationPatch }
    }));
};

const updateFileProgressFromTask = (sessionId: string, task: any) => 
  (dispatch: any, getState: () => RootState) => {
    const state = getState().upload.sessions[sessionId];
    if (!state) return;

    const normalized = normalizeTask(task);
    if (!normalized.isProcessingTask || state.localPhase !== "processing") return;
    const { taskId, assetId } = normalized;
    if (!assetId) return;

    const fileProgresses = state.fileProgresses || [];
    if (!fileProgresses.some(fp => fp.assetId === assetId)) return;

    const updatedFiles = fileProgresses.map(fp => 
      fp.assetId === assetId ? applyPreprocessToFile(fp, normalized, task) : fp
    );

    const newTaskProgresses = { ...state.taskProgresses, [taskId]: normalized.phaseProgress ?? normalized.progress };
    const newTaskStatuses = { ...state.taskStatuses, [taskId]: normalized.status };
    const newTaskMeta = { ...state.taskMeta, [taskId]: { assetId, name: normalized.taskName } };
    
    let currentProcessingTasks = [...(state.processingTasks || [])];
    if (normalized.isProcessingTask && !currentProcessingTasks.includes(taskId)) {
      currentProcessingTasks.push(taskId);
    }

    const uploadPct = calculateOverallProgress(updatedFiles);
    const processingPct = calculateProcessingProgressPerAsset(
      updatedFiles, newTaskProgresses, newTaskStatuses, newTaskMeta
    );
    const newPhase = resolveSessionPhase(updatedFiles, state.localPhase);

    const terminalPhases = ["done", "failed", "partial_success", "action_required"];
    const durationPatch = terminalPhases.includes(newPhase) && !state.duration && state.startTime
      ? { duration: Date.now() - state.startTime }
      : {};

    dispatch(setSessionState({
      sessionId,
      patch: {
        fileProgresses: updatedFiles,
        taskProgresses: newTaskProgresses,
        taskStatuses: newTaskStatuses,
        taskMeta: newTaskMeta,
        processingTasks: currentProcessingTasks,
        uploadPct,
        processingPct,
        localPhase: newPhase,
        ...durationPatch,
      }
    }));
};
