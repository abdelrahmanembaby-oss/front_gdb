import type { FileProgress } from "../types/upload.types";
import { UPLOAD_WEIGHT } from "./uploadProgress";

export const PROCESSING_LIKE_ASSET_STATUSES = new Set(["pending_ingest", "scouting", "processing"]);

// Must stay in sync with VALIDATION_ERROR_CODES in app/constants/assets.py (backend).
const VALIDATION_ERROR_CODES = new Set([
  "DATA_VALIDATION",
  "missing_crs",
  "unreadable_file",
  "unsupported_flatgeobuf_version",
  "FILE_SIZE_LIMIT_EXCEEDED",
  "STORAGE_QUOTA_EXCEEDED",
]);

type FailureMessageInput = {
  asset?: any;
  task?: any;
  metadata?: Record<string, any> | null;
  blockingIssues?: Array<{ code?: string | null; message?: string | null }> | null;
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
  fallback = "Processing failed. Please try again or contact support.",
}: FailureMessageInput): string => {
  const taskResult = task?.result;
  const taskErrorDetails = taskResult?.error_details || task?.error_details;

  // 1. Resolve the error code for sanitization
  const code =
    blockingIssues?.[0]?.code ||
    asset?.blocking_issues?.[0]?.code ||
    metadata?.validation_error ||
    taskErrorDetails?.code ||
    taskResult?.code ||
    task?.code;

  // 2. Resolve the message
  const rawMessage =
    blockingIssues?.[0]?.message ||
    asset?.blocking_issues?.[0]?.message ||
    metadata?.error_message ||
    taskErrorDetails?.user_message ||
    taskResult?.message ||
    task?.message ||
    existingError;

  // 3. Apply "Sanitize-by-Default"
  // Only whitelisted validation codes are allowed to show their raw message.
  // Everything else is masked — existingError included.
  if (code && VALIDATION_ERROR_CODES.has(code)) {
    return rawMessage || fallback;
  }

  return fallback;
};
