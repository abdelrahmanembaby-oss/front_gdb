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
    if (state.phase !== "processing" || !state.processingTasks.length) return;
    tasks.forEach(task => {
      if (state.processingTasks.includes(task.task_id) && task.name === "preprocess_asset") {
        this.updateFileProgressFromTask(sessionId, task);
      }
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

  private updateFileProgressFromTask(sessionId: string, task: any) {
    const taskId = task.task_id || task.id;
    const taskName = task.name;
    const status = task.status;
    const progress = getTaskProgress(task);
    const assetId = getTaskMetadata(task, "asset_id");

    const state = this.getState(sessionId);
    let currentProcessingTasks = state.processingTasks || [];
    if (taskName === "preprocess_asset" && !currentProcessingTasks.includes(taskId)) {
      currentProcessingTasks = [...currentProcessingTasks, taskId];
    }

    const fileProgresses = state.fileProgresses || [];
    const isEscalating =
      task?.progress_message?.toLowerCase().includes("escalating") ||
      task?.retry_count > 0 ||
      task?.escalated_from_id != null;

    const assetFiles = taskName === "preprocess_asset" && assetId
      ? fileProgresses.filter(fp => fp.assetId === assetId)
      : [];

    if (taskName !== "preprocess_asset" || !assetId || assetFiles.length === 0) {
      if (currentProcessingTasks.length !== state.processingTasks.length) {
        this.setState(sessionId, { processingTasks: currentProcessingTasks });
      }
      return;
    }

    const updatedFiles = fileProgresses.map(fp => {
      if (fp.assetId !== assetId) return fp;

      if (status === "SUCCESS") {
        return { ...fp, status: "completed" as const, loaded: fp.size };
      } else if (["FAILURE", "CANCELLED"].includes(status)) {
        if (isEscalating) {
          const baseLoaded = UploadProgressCalculator.calculateLoaded(fp, 0, true);
          return { ...fp, status: "processing" as const, loaded: baseLoaded };
        } else {
          const failure = this.getTaskFailureInfo(task);
          return { ...fp, status: "failed" as const, error: failure.message };
        }
      } else {
        const newLoaded = UploadProgressCalculator.calculateLoaded(fp, progress, true);
        return { ...fp, status: "processing" as const, loaded: newLoaded };
      }
    });

    const uploadPct = UploadProgressCalculator.calculateOverallProgress(updatedFiles);
    const newTaskProgresses = { ...state.taskProgresses, [taskId]: progress };
    const newTaskStatuses = { ...state.taskStatuses, [taskId]: status };
    const processingPct = UploadProgressCalculator.calculateProcessingProgress(
      currentProcessingTasks,
      newTaskProgresses,
      newTaskStatuses,
    );

    const failureInfo = status === "FAILURE" && !isEscalating ? this.getTaskFailureInfo(task) : null;
    this.setState(sessionId, {
      fileProgresses: updatedFiles,
      taskProgresses: newTaskProgresses,
      taskStatuses: newTaskStatuses,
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
