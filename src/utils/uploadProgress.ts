import type { FileProgress } from "../types/upload.types";

export const UPLOAD_WEIGHT = 0.7;
export const PROCESSING_WEIGHT = 0.3;

/**
 * Calculate loaded bytes for a file based on raw progress.
 * Logic: 0-70% during byte transfer, 70-100% during task processing.
 */
export const calculateLoaded = (file: FileProgress, rawProgress: number, isProcessing: boolean): number => {
  if (!file.isWeighted) {
    return isProcessing ? file.size : Math.round((rawProgress / 100) * file.size);
  }

  if (isProcessing) {
    const visualPct = (UPLOAD_WEIGHT * 100) + (PROCESSING_WEIGHT * rawProgress);
    return Math.round((visualPct / 100) * file.size);
  }
  
  return Math.round((rawProgress / 100) * UPLOAD_WEIGHT * file.size);
};

/**
 * Calculate overall session percentage based on individual file states.
 */
export const calculateOverallProgress = (files: FileProgress[]): number => {
  if (files.length === 0) return 0;

  const totalLoaded = files.reduce((sum, f) => {
    // 🚀 Terminal statuses always count as 100% done
    if (["completed", "failed", "action_required", "skipped", "cancelled"].includes(f.status)) {
      return sum + f.size;
    }
    return sum + f.loaded;
  }, 0);
  
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  return totalSize > 0 ? Math.round((totalLoaded / totalSize) * 100) : 0;
};

/**
 * Calculate background task progress per asset group.
 */
export const calculateProcessingProgressPerAsset = (
  files: FileProgress[],
  taskProgresses: Record<string, number>,
  taskStatuses: Record<string, string>,
  taskMeta: Record<string, { assetId?: string; name?: string }>,
): number => {
  const assetIds = Array.from(new Set((files || []).map(f => f.assetId).filter(Boolean))) as string[];
  if (assetIds.length === 0) return 0;

  const byAsset: Record<string, string[]> = {};
  assetIds.forEach(a => { byAsset[a] = []; });

  Object.entries(taskMeta || {}).forEach(([taskId, meta]) => {
    const assetId = meta?.assetId;
    if (assetId && byAsset[assetId] && meta?.name === "preprocess_asset") {
      byAsset[assetId].push(taskId);
    }
  });

  const perAssetProgress = assetIds.map(assetId => {
    const preprocessIds = byAsset[assetId];

    // Check if Redux already says it's done
    const assetFile = files.find(f => f.assetId === assetId);
    if (assetFile && ["completed", "failed", "action_required", "skipped", "cancelled"].includes(assetFile.status)) {
      return 100;
    }

    if (preprocessIds.length > 0) {
      const anyTerminal = preprocessIds.some(id => ["SUCCESS", "FAILURE", "CANCELLED"].includes(taskStatuses[id]));
      if (anyTerminal) return 100;
      const best = Math.max(...preprocessIds.map(id => taskProgresses[id] || 0), 0);
      return Math.round(best);
    }

    return 0;
  });

  const total = perAssetProgress.reduce((sum, p) => sum + p, 0);
  return Math.round(total / perAssetProgress.length);
};

/**
 * Unified logic to determine the overall UI phase based on individual file states.
 * This is the SINGLE SOURCE OF TRUTH for phase transitions.
 */
export const resolveSessionPhase = (
  fileProgresses: FileProgress[],
  currentPhase: string
): any => {
  if (fileProgresses.length === 0) return currentPhase;

  // A session is terminal only when ALL files have reached a final state.
  // 'processing' is NOT a terminal state; it is an in-flight state.
  const allTerminal = fileProgresses.every((f) =>
    ["completed", "failed", "action_required", "skipped", "cancelled"].includes(f.status)
  );

  if (!allTerminal) {
    // If any file is still uploading, stay in 'uploading'
    if (fileProgresses.some(f => f.status === "uploading" || f.status === "pending")) {
      return "uploading";
    }
    // Otherwise, if files are moving to tasks, stay in 'processing'
    return "processing";
  }

  // Once everything is truly terminal, determine the final phase
  const anyAction = fileProgresses.some((f) => f.status === "action_required");
  const anyFailed = fileProgresses.some((f) => f.status === "failed");
  const anyReady = fileProgresses.some((f) => f.status === "completed" || f.status === "skipped");

  if (anyAction) return "action_required";
  if (anyFailed && anyReady) return "partial_success";
  if (anyFailed) return "failed";
  return "done";
};
