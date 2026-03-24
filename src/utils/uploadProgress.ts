import type { FileProgress } from "../types/upload.types";

export const UPLOAD_WEIGHT = 0.7;
export const PROCESSING_WEIGHT = 0.3;

/**
 * Progress calculation utilities for upload workflow
 * Handles weighted progress (70% upload, 30% processing) for map files
 */
export class UploadProgressCalculator {
  /**
   * Calculate loaded bytes for a file based on raw progress
   * @param file - File progress object
   * @param rawProgress - Raw progress percentage (0-100)
   * @param isProcessing - Whether this is processing progress (vs upload progress)
   */
  static calculateLoaded(file: FileProgress, rawProgress: number, isProcessing: boolean): number {
    if (!file.isWeighted) {
      // Non-weighted files show upload progress normally, processing doesn't affect visual
      return isProcessing ? file.size : Math.round((rawProgress / 100) * file.size);
    }

    // Weighted files: 0-70% during upload, 70-100% during processing
    if (isProcessing) {
      // Map processing progress (0-100%) to visual range (70-100%)
      const visualPct = UPLOAD_WEIGHT * 100 + (PROCESSING_WEIGHT * rawProgress);
      return Math.round((visualPct / 100) * file.size);
    } else {
      // Upload progress: scale to 0-70%
      return Math.round((rawProgress / 100) * UPLOAD_WEIGHT * file.size);
    }
  }

  /**
   * Calculate overall upload percentage from file progresses
   */
  static calculateOverallProgress(files: FileProgress[]): number {
    if (files.length === 0) return 0;

    const totalLoaded = files.reduce((sum, f) => sum + f.loaded, 0);
    const totalSize = files.reduce((sum, f) => sum + f.size, 0);

    return totalSize > 0 ? Math.round((totalLoaded / totalSize) * 100) : 0;
  }

  /**
   * Calculate processing progress from task states
   */
  static calculateProcessingProgress(
    taskIds: string[],
    taskProgresses: Record<string, number>,
    taskStatuses: Record<string, string>
  ): number {
    const uniqueTasks = Array.from(new Set(taskIds));
    if (uniqueTasks.length === 0) return 0;

    let totalProgress = 0;
    uniqueTasks.forEach(id => {
      // Check if completed (100%), otherwise use tracked progress
      const isCompleted = ["SUCCESS", "FAILURE", "CANCELLED"].includes(taskStatuses[id]);
      const progress = isCompleted ? 100 : (taskProgresses[id] || 0);
      totalProgress += progress;
    });

    return Math.round(totalProgress / uniqueTasks.length);
  }
}
