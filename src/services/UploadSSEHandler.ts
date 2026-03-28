/**
 * SSE event handler for upload sessions.
 * Updates file progress and task progress from TASK_STATE / ASSET_UPDATED events.
 * Does NOT set phase — phase is derived by useDerivedUploadPhase from server asset state.
 */

import { SSEEventType } from "../constants/sseEvents";
import type { UploadSessionState, FileProgress } from "../types/upload.types";
import { getTaskMetadata, getTaskProgress } from "../utils/taskUtils";
import { UploadProgressCalculator } from "../utils/uploadProgress";

type GetState = (sessionId: string) => UploadSessionState;
type SetState = (sessionId: string, patch: Partial<UploadSessionState>) => void;
type SetFileProgress = (sessionId: string, filename: string, patch: Partial<FileProgress>) => void;

export class UploadSSEHandler {
  constructor(
    private getState: GetState,
    private setState: SetState,
    private setFileProgress: SetFileProgress,
  ) {}

  handleSSEEvent(sessionId: string, event: { event_type: string; data: any }) {
    if (event.event_type === SSEEventType.TASK_STATE) {
      this.updateFileProgressFromTask(sessionId, event.data);
    } else if (event.event_type === SSEEventType.ASSET_UPDATED) {
      this.updateFileProgressFromAsset(sessionId, event.data);
    }
  }

  syncTasks(sessionId: string, tasks: any[]) {
    const state = this.getState(sessionId);
    if (state.localPhase !== "processing") return;

    const activeAssetIds = new Set(
      (state.fileProgresses || []).map(fp => fp.assetId).filter(Boolean) as string[]
    );

    tasks.forEach(task => {
      const taskName = task?.name;
      if (taskName !== "preprocess_asset") return;

      const assetId = getTaskMetadata(task, "asset_id");
      if (assetId && !activeAssetIds.has(assetId)) return;

      this.updateFileProgressFromTask(sessionId, task);
    });
  }

  private getTaskFailureInfo(task: any): { message: string; code?: string | null; details?: any | null } {
    const result = task?.result || {};
    const errorDetails = result?.error_details || task?.error_details || task?.errorDetails || null;
    const message =
      errorDetails?.user_message ||
      result?.message ||
      task?.message ||
      task?.progress_message ||
      "Processing failed";
    const code = result?.failure_code || task?.failure_code || errorDetails?.code || null;
    return { message, code, details: errorDetails };
  }

  private mapPhaseProgress(taskName: string, progress: number): number | null {
    if (taskName === "preprocess_asset") return progress;
    return null;
  }

  private normalizeTask(task: any) {
    const taskId = task.task_id || task.id;
    const taskName = task.name;
    const status = task.status;
    const progress = getTaskProgress(task);
    const assetId = getTaskMetadata(task, "asset_id");
    const isEscalating =
      task?.progress_message?.toLowerCase().includes("escalating") ||
      task?.retry_count > 0 ||
      task?.escalated_from_id != null;
    const phaseProgress = this.mapPhaseProgress(taskName, progress);
    const isProcessingTask = taskName === "preprocess_asset";

    return {
      taskId,
      taskName,
      status,
      progress,
      assetId,
      isEscalating,
      phaseProgress,
      isProcessingTask,
    };
  }

  private applyPreprocessToFile(
    fp: FileProgress,
    task: ReturnType<UploadSSEHandler["normalizeTask"]>,
    rawTask: any,
  ): FileProgress {
    if (task.status === "SUCCESS") {
      return { ...fp, status: "completed" as const, loaded: fp.size };
    }
    if (["FAILURE", "CANCELLED"].includes(task.status)) {
      if (task.isEscalating) {
        const baseLoaded = UploadProgressCalculator.calculateLoaded(fp, 0, true);
        return { ...fp, status: "processing" as const, loaded: baseLoaded };
      }
      const failure = this.getTaskFailureInfo(rawTask);
      // 🚀 FORCE 100% loaded on failure to allow the overall bar to complete
      return { ...fp, status: "failed" as const, error: failure.message, loaded: fp.size };
    }
    const newLoaded = UploadProgressCalculator.calculateLoaded(fp, task.phaseProgress ?? 0, true);
    return { ...fp, status: "processing" as const, loaded: newLoaded };
  }

  private _resolveSessionPhase(updatedFiles: FileProgress[], currentPhase: string): any {
    const allTerminal = updatedFiles.length > 0 && updatedFiles.every(f => 
      ["completed", "failed", "action_required", "skipped", "cancelled"].includes(f.status)
    );

    if (!allTerminal || !["processing", "uploading"].includes(currentPhase)) {
      return currentPhase;
    }

    const anyAction = updatedFiles.some(f => f.status === "action_required");
    const anyFailed = updatedFiles.some(f => f.status === "failed");
    const anyReady = updatedFiles.some(f => f.status === "completed" || f.status === "skipped");

    if (anyAction) return "action_required";
    if (anyFailed && anyReady) return "partial_success";
    if (anyFailed) return "failed";
    return "done";
  }

  private updateFileProgressFromAsset(sessionId: string, asset: any) {
    const assetId = asset.asset_id || asset.id;
    const status = asset.status;
    const metadata = asset.metadata || {};
    const blockingIssues = asset.blocking_issues || [];
    const primaryIssue = blockingIssues[0] || null;

    const state = this.getState(sessionId);
    const fileProgresses = state.fileProgresses || [];

    const assetFiles = fileProgresses.filter(fp => fp.assetId === assetId);
    if (assetFiles.length === 0) return;

    const updatedFiles = fileProgresses.map(fp => {
      if (fp.assetId !== assetId) return fp;

      if (status === "failed") {
        const errorMsg = metadata.error_message || metadata.validation_error || "Asset processing failed";
        return { ...fp, status: "failed" as const, error: errorMsg, loaded: fp.size };
      }

      if (status === "action_required") {
        const errorMsg = primaryIssue?.message || metadata.error_message || "User action required";
        return { ...fp, status: "action_required" as const, error: errorMsg, loaded: fp.size };
      }

      if (status === "ready") {
        return { ...fp, status: "completed" as const, loaded: fp.size };
      }

      return fp;
    });

    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updatedFiles);
    const processingPct = UploadProgressCalculator.calculateProcessingProgressPerAsset(
      updatedFiles,
      state.taskProgresses,
      state.taskStatuses,
      state.taskMeta || {},
    );

    const newPhase = this._resolveSessionPhase(updatedFiles, state.localPhase);

    this.setState(sessionId, {
      fileProgresses: updatedFiles,
      uploadPct,
      processingPct,
      localPhase: newPhase,
    });
  }

  private updateFileProgressFromTask(sessionId: string, task: any) {
    const normalized = this.normalizeTask(task);
    const { taskId, taskName, status, progress, assetId } = normalized;

    const state = this.getState(sessionId);
    let currentProcessingTasks = state.processingTasks || [];
    if (normalized.isProcessingTask && !currentProcessingTasks.includes(taskId)) {
      currentProcessingTasks = [...currentProcessingTasks, taskId];
    }

    const fileProgresses = state.fileProgresses || [];

    const assetFiles = assetId
      ? fileProgresses.filter(fp => fp.assetId === assetId)
      : [];

    if (!assetId || assetFiles.length === 0) {
      if (currentProcessingTasks.length !== state.processingTasks.length) {
        this.setState(sessionId, { processingTasks: currentProcessingTasks });
      }
      return;
    }

    const updatedFiles = fileProgresses.map(fp => {
      if (fp.assetId !== assetId) return fp;
      return this.applyPreprocessToFile(fp, normalized, task);
    });

    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updatedFiles);
    let effectiveStatus = status;
    let effectiveProgress = progress;

    if (taskName === "preprocess_asset") {
      effectiveProgress = normalized.phaseProgress ?? progress;
    }

    const newTaskProgresses = { ...state.taskProgresses, [taskId]: effectiveProgress };
    const newTaskStatuses = { ...state.taskStatuses, [taskId]: effectiveStatus };
    const newTaskMeta = {
      ...(state.taskMeta || {}),
      [taskId]: {
        assetId,
        name: taskName,
      },
    };
    const processingPct = UploadProgressCalculator.calculateProcessingProgressPerAsset(
      updatedFiles,
      newTaskProgresses,
      newTaskStatuses,
      newTaskMeta,
    );

    const newPhase = this._resolveSessionPhase(updatedFiles, state.localPhase);

    this.setState(sessionId, {
      fileProgresses: updatedFiles,
      taskProgresses: newTaskProgresses,
      taskStatuses: newTaskStatuses,
      taskMeta: newTaskMeta,
      processingTasks: currentProcessingTasks,
      uploadPct,
      processingPct,
      localPhase: newPhase,
    });
  }
}
