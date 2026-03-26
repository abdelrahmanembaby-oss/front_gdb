/**
 * SSE event handler for upload sessions.
 * Routes TASK_STATE events to file progress updates and triggers phase transitions.
 */

import { SSEEventType } from "../constants/sseEvents";
import type { UploadSessionState, FileProgress } from "../types/upload.types";
import { getTaskMetadata, getTaskProgress } from "../utils/taskUtils";
import { UploadProgressCalculator } from "../utils/uploadProgress";

type GetState = (sessionId: string) => UploadSessionState;
type SetState = (sessionId: string, patch: Partial<UploadSessionState>) => void;
type SetFileProgress = (sessionId: string, filename: string, patch: Partial<FileProgress>) => void;
type CheckPhaseTransition = (sessionId: string) => void;

export class UploadSSEHandler {
  constructor(
    private getState: GetState,
    private setState: SetState,
    private setFileProgress: SetFileProgress,
    private checkPhaseTransition: CheckPhaseTransition,
  ) {}

  handleSSEEvent(sessionId: string, event: { event_type: string; data: any }) {
    if (event.event_type !== SSEEventType.TASK_STATE) return;
    this.updateFileProgressFromTask(sessionId, event.data);
    this.checkPhaseTransition(sessionId);
  }

  syncTasks(sessionId: string, tasks: any[]) {
    const state = this.getState(sessionId);
    if (state.phase !== "processing") return;

    const activeAssetIds = new Set(
      (state.fileProgresses || []).map(fp => fp.assetId).filter(Boolean) as string[]
    );

    tasks.forEach(task => {
      // Only consider upload processing tasks
      const taskName = task?.name;
      if (taskName !== "scout_asset" && taskName !== "preprocess_asset") return;

      const assetId = getTaskMetadata(task, "asset_id");
      if (assetId && !activeAssetIds.has(assetId)) return;

      this.updateFileProgressFromTask(sessionId, task);
    });

    this.checkPhaseTransition(sessionId);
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
    if (taskName === "scout_asset") return progress * (1 / 6);
    if (taskName === "preprocess_asset") return 16.6667 + (progress * 0.833333);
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
    const suggestedStatus = taskName === "scout_asset" ? getTaskMetadata(task, "suggested_status") : null;
    const alreadyOptimized = taskName === "scout_asset" ? getTaskMetadata(task, "is_already_optimized") : null;
    const phaseProgress = this.mapPhaseProgress(taskName, progress);
    const isProcessingTask = taskName === "preprocess_asset" || taskName === "scout_asset";

    return {
      taskId,
      taskName,
      status,
      progress,
      assetId,
      isEscalating,
      suggestedStatus,
      alreadyOptimized,
      phaseProgress,
      isProcessingTask,
    };
  }

  private applyScoutToFile(
    fp: FileProgress,
    task: ReturnType<UploadSSEHandler["normalizeTask"]>,
    rawTask: any,
  ): FileProgress {
    if (task.status === "SUCCESS") {
      if (task.suggestedStatus === "FAILED") {
        const failure = this.getTaskFailureInfo(rawTask);
        return { ...fp, status: "failed" as const, error: failure.message };
      }
      if (task.suggestedStatus === "READY" || task.alreadyOptimized) {
        return { ...fp, status: "completed" as const, loaded: fp.size };
      }
      const newLoaded = UploadProgressCalculator.calculateLoaded(fp, task.phaseProgress ?? 0, true);
      return { ...fp, status: "processing" as const, loaded: newLoaded };
    }
    if (["FAILURE", "CANCELLED"].includes(task.status)) {
      const failure = this.getTaskFailureInfo(rawTask);
      return { ...fp, status: "failed" as const, error: failure.message };
    }
    const newLoaded = UploadProgressCalculator.calculateLoaded(fp, task.phaseProgress ?? 0, true);
    return { ...fp, status: "processing" as const, loaded: newLoaded };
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
      return { ...fp, status: "failed" as const, error: failure.message };
    }
    const newLoaded = UploadProgressCalculator.calculateLoaded(fp, task.phaseProgress ?? 0, true);
    return { ...fp, status: "processing" as const, loaded: newLoaded };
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

      if (taskName === "scout_asset") {
        return this.applyScoutToFile(fp, normalized, task);
      }

      return this.applyPreprocessToFile(fp, normalized, task);
    });

    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updatedFiles);
    let effectiveStatus = status;
    let effectiveProgress = progress;

    // Scout is a gate before preprocess. If scout succeeded but indicates PROCESSING,
    // keep processing progress low (do not jump to 100%).
    if (taskName === "scout_asset" && status === "SUCCESS") {
      if (normalized.suggestedStatus !== "READY" && !normalized.alreadyOptimized) {
        effectiveStatus = "PROGRESS";
        effectiveProgress = normalized.phaseProgress ?? progress;
      }
    }
    if (taskName === "scout_asset" && status !== "SUCCESS") {
      effectiveProgress = normalized.phaseProgress ?? progress;
    }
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
        suggestedStatus: normalized.suggestedStatus ?? undefined,
        alreadyOptimized: normalized.alreadyOptimized ?? undefined,
      },
    };
    const processingPct = UploadProgressCalculator.calculateProcessingProgressPerAsset(
      updatedFiles,
      newTaskProgresses,
      newTaskStatuses,
      newTaskMeta,
    );

    const failureInfo = status === "FAILURE" && !normalized.isEscalating ? this.getTaskFailureInfo(task) : null;
    this.setState(sessionId, {
      fileProgresses: updatedFiles,
      taskProgresses: newTaskProgresses,
      taskStatuses: newTaskStatuses,
      taskMeta: newTaskMeta,
      processingTasks: currentProcessingTasks,
      uploadPct,
      processingPct,
      ...(failureInfo ? {
        errorMessage: failureInfo.message,
        errorCode: failureInfo.code ?? "PROCESSING_FAILED",
        errorDetails: failureInfo.details ?? null,
      } : {}),
    });
  }
}
