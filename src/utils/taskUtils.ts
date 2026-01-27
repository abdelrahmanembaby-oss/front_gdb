/**
 * Unified utility for extracting metadata from nested Task objects.
 * Handles the "Deep Dive" into details.args and result.payload.
 */

export const getTaskMetadata = (task: any, key: string): any => {
  if (!task) return undefined;

  // 1. Check top level
  if (task[key] !== undefined) return task[key];

  // 2. Check task.details.args (Input Context)
  const details = task.details || {};
  const args = details.args || {};
  if (args[key] !== undefined) return args[key];
  if (details[key] !== undefined) return details[key]; // Flat fallback

  // 3. Check task.result.payload (Output Data)
  const result = task.result || {};
  const payload = result.payload || {};
  if (payload[key] !== undefined) return payload[key];
  if (result[key] !== undefined) return result[key]; // Flat fallback

  return undefined;
};

/**
 * Extract the best progress value from a task.
 * Prioritizes progress_percent, then progress.
 */
export const getTaskProgress = (task: any): number => {
  const raw = task.progress_percent ?? task.progress;
  if (raw !== undefined && raw !== null) return Number(raw);
  
  // Implicit progress based on status
  const status = task.status;
  if (["SUCCESS", "COMPLETED"].includes(status)) return 100;
  if (["FAILURE", "REVOKED", "CANCELLED"].includes(status)) return 0;
  
  return 0;
};
