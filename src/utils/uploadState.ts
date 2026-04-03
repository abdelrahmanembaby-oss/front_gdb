import type { FileProgress } from "../types/upload.types";
import { UPLOAD_WEIGHT } from "./uploadProgress";

export const PROCESSING_LIKE_ASSET_STATUSES = new Set(["pending_ingest", "scouting", "processing"]);

const GENERIC_FAILURE_MESSAGES = new Set(["Failed", "Processing failed"]);

type FailureMessageInput = {
  asset?: any;
  task?: any;
  metadata?: Record<string, any> | null;
  blockingIssues?: Array<{ message?: string | null }> | null;
  existingError?: string | null;
  fallback?: string;
};

export const normalizeAssetUploadStatus = (
  status: string | undefined,
  fallback: FileProgress["status"] = "pending",
): FileProgress["status"] => {
  if (!status) return fallback;
  if (status === "ready") return "completed";
  if (status === "action_required") return "action_required";
  if (status === "failed") return "failed";
  if (PROCESSING_LIKE_ASSET_STATUSES.has(status)) return "processing";
  if (status === "uploading") return "pending";
  return fallback;
};

export const deriveRehydratedLoaded = (status: string | undefined, size: number): number => {
  const normalizedStatus = normalizeAssetUploadStatus(status);
  if (["completed", "failed", "action_required"].includes(normalizedStatus)) return size;
  if (normalizedStatus === "processing") return Math.round(size * UPLOAD_WEIGHT);
  return 0;
};

export const resolveUploadFileError = ({
  asset,
  task,
  metadata,
  blockingIssues,
  existingError,
  fallback = "Failed",
}: FailureMessageInput): string => {
  const taskResult = task?.result;
  const taskErrorDetails = taskResult?.error_details || task?.error_details;
  const message =
    blockingIssues?.[0]?.message ||
    asset?.blocking_issues?.[0]?.message ||
    metadata?.error_message ||
    metadata?.validation_error ||
    taskErrorDetails?.user_message ||
    taskResult?.message ||
    task?.message ||
    existingError;

  if (message && !GENERIC_FAILURE_MESSAGES.has(message)) {
    const lowercased = message.toLowerCase();
    if (lowercased.includes("exceeds the limit") || lowercased.includes("set_int_max_str_digits")) {
      return "File size is invalid or too large. Please choose a smaller file within your tier limit.";
    }

    return message;
  }

  if (existingError) {
    return existingError;
  }

  return fallback;
};
