import type { FileProgress } from "../types/upload.types";

/**
 * Calculate overall session percentage from raw file bytes.
 * - pending/uploading: raw loaded bytes count
 * - processing: full size counts (GCS upload is done)
 * - terminal (completed/failed/etc): full size counts
 */
export const calculateOverallProgress = (files: FileProgress[]): number => {
  if (files.length === 0) return 0;
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  if (totalSize === 0) return 0;
  const totalLoaded = files.reduce((sum, f) => {
    if (["completed", "failed", "action_required", "skipped", "cancelled", "processing"].includes(f.status)) {
      return sum + f.size;
    }
    return sum + f.loaded; // raw GCS bytes
  }, 0);
  return Math.round((totalLoaded / totalSize) * 100);
};

/**
 * Compute display percentage (0–100) for a single file.
 *
 * Phase mapping:
 *   pending    →  0%
 *   uploading  →  raw bytes / size × 70   (0 → 70%)
 *   processing →  70 + task × 30          (70 → 100%)
 *   terminal   →  100%
 *
 * @param taskProgress  0–100 from TASK_STATE, null if not yet started (stays at 70%)
 */
export const getFileDisplayPct = (
  file: FileProgress,
  taskProgress: number | null,
): number => {
  const { status, loaded, size } = file;
  if (size <= 0) return 0;
  if (["completed", "skipped", "failed", "cancelled", "action_required"].includes(status)) return 100;
  if (status === "uploading") return Math.round((loaded / size) * 70);
  if (status === "processing") return 70 + Math.round((taskProgress ?? 0) * 0.3);
  return 0; // pending
};

/**
 * Calculate background task progress per asset group (used for processingPct in Redux).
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
    const assetFile = files.find(f => f.assetId === assetId);
    if (assetFile && ["completed", "failed", "action_required", "skipped", "cancelled"].includes(assetFile.status)) {
      return 100;
    }
    const preprocessIds = byAsset[assetId];
    if (preprocessIds.length > 0) {
      const anyTerminal = preprocessIds.some(id => ["SUCCESS", "FAILURE", "CANCELLED"].includes(taskStatuses[id]));
      if (anyTerminal) return 100;
      return Math.max(...preprocessIds.map(id => taskProgresses[id] || 0), 0);
    }
    return 0;
  });

  const total = perAssetProgress.reduce((sum, p) => sum + p, 0);
  return Math.round(total / perAssetProgress.length);
};

/**
 * Unified logic to determine the overall UI phase from individual file states.
 */
export const resolveSessionPhase = (
  fileProgresses: FileProgress[],
  currentPhase: string,
): any => {
  if (fileProgresses.length === 0) return currentPhase;

  const allTerminal = fileProgresses.every((f) =>
    ["completed", "failed", "action_required", "skipped", "cancelled"].includes(f.status)
  );

  if (!allTerminal) {
    if (fileProgresses.some(f => f.status === "uploading" || f.status === "pending")) {
      return "uploading";
    }
    return "processing";
  }

  const anyAction = fileProgresses.some((f) => f.status === "action_required");
  const anyFailed = fileProgresses.some((f) => f.status === "failed");
  const anyReady = fileProgresses.some((f) => f.status === "completed" || f.status === "skipped");

  if (anyAction) return "action_required";
  if (anyFailed && anyReady) return "partial_success";
  if (anyFailed) return "failed";
  return "done";
};
