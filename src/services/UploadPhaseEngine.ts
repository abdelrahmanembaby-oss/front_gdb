/**
 * Phase transition state machine for upload sessions.
 * Manages the safety timer and determines the final upload phase
 * (done / partial_success / failed / canceled) once all file transfers complete.
 */

import type { UploadSessionState } from "../types/upload.types";

type GetState = (sessionId: string) => UploadSessionState;
type SetState = (sessionId: string, patch: Partial<UploadSessionState>) => void;

export class UploadPhaseEngine {
  private _safetyTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private getState: GetState,
    private setState: SetState,
  ) {}

  armSafetyTimer(sessionId: string) {
    this.clearSafetyTimer(sessionId);
    const timer = setTimeout(() => {
      this.checkPhaseTransition(sessionId);
    }, 30_000);
    this._safetyTimers.set(sessionId, timer);
  }

  clearSafetyTimer(sessionId: string) {
    const t = this._safetyTimers.get(sessionId);
    if (t) { clearTimeout(t); this._safetyTimers.delete(sessionId); }
  }

  /**
   * Evaluate whether the processing phase is complete and apply the final phase.
   * Only transitions when phase === "processing".
   */
  checkPhaseTransition(sessionId: string) {
    const state = this.getState(sessionId);
    if (state.phase !== "processing") return;

    const processingPct = state.processingPct || 0;
    const hasTasks = state.processingTasks.length > 0;
    
    const fileProgresses = state.fileProgresses || [];
    const isAnyFileProcessing = fileProgresses.some(f => f.status === "processing");

    // 🚀 Wait if tasks are running OR if files are still marked as 'processing' (Ghost Task phase)
    if (hasTasks && processingPct < 100) return;
    if (isAnyFileProcessing) return;

    const completedCount = fileProgresses.filter(f => f.status === "completed").length;
    const failedCount = fileProgresses.filter(f => f.status === "failed").length;
    const actionRequiredCount = fileProgresses.filter(f => f.status === "action_required").length;
    const totalCount = fileProgresses.length;
    const allTerminal = fileProgresses.every(f =>
      ["completed", "failed", "cancelled", "action_required"].includes(f.status)
    );

    if (!allTerminal && hasTasks) return;

    let finalPhase: UploadSessionState["phase"] = "done";
    if (completedCount === totalCount) {
      finalPhase = "done";
    } else if (completedCount > 0 && (failedCount > 0 || actionRequiredCount > 0)) {
      finalPhase = "partial_success";
    } else if (actionRequiredCount > 0 && completedCount === 0 && failedCount === 0) {
      finalPhase = "action_required";
    } else if (failedCount === totalCount) {
      finalPhase = "failed";
    }

    this.clearSafetyTimer(sessionId);
    const duration = state.startTime ? Date.now() - state.startTime : null;
    this.setState(sessionId, { phase: finalPhase, duration });
  }
}
