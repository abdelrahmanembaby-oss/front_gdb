import React from "react";
import { Button } from "@heroui/react";
import {
  FiCheckCircle,
  FiXCircle,
  FiAlertTriangle,
  FiAlertCircle,
  FiHardDrive
} from "react-icons/fi";
import { formatMs, formatBytes } from "../../../../utils/uploadUtils";
import { deriveDatasetLabel } from "../../../../utils/uploadUtils";
import type { FileProgress, UploadPhase } from "../../../../types/upload.types";

interface TerminalPhaseProps {
  phase: UploadPhase;
  uploadedCount?: number;
  skippedCount?: number;
  uploadDurationMs?: number | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  errorDetails?: Record<string, any> | null;
  failedFileDetails?: FileProgress[];
  fileProgresses?: FileProgress[];
  usedBytes?: number;
  maxStorageGb?: number;
  onDismiss: () => void;
  onManageAssets?: () => void;
  onOpenCatalog?: () => void;
}

const ERROR_TITLES: Record<string, string> = {
  no_crs: "Missing coordinate system",
  DATA_VALIDATION: "Data validation failed",
  PROCESSING_FAILED: "Processing failed",
  metadata_extraction_timeout: "Metadata extraction timed out",
};

// --- Helper: group fileProgresses by assetId, pick representative file ---
const buildRepresentativeFiles = (fileProgresses: FileProgress[]): FileProgress[] => {
  const grouped = new Map<string, FileProgress[]>();
  fileProgresses.forEach((fp) => {
    const key = fp.assetId || `file:${fp.filename}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(fp);
  });
  return Array.from(grouped.values()).map(
    (files) => files.find((f) => f.isWeighted) || files[0]
  );
};

// --- Sub-component: per-asset summary row ---
const AssetSummaryCard: React.FC<{ fp: FileProgress; onOpenCatalog?: () => void }> = ({ fp, onOpenCatalog }) => {
  const label = deriveDatasetLabel(fp);

  if (fp.status === "completed" || fp.status === "skipped") {
    return (
      <div className="flex items-center gap-2 py-1.5">
        <FiCheckCircle className="text-green-500 flex-shrink-0" size={13} />
        <span className="text-xs text-slate-700 truncate">{label}</span>
      </div>
    );
  }
  if (fp.status === "failed") {
    return (
      <div className="py-1.5">
        <div className="flex items-center gap-2">
          <FiXCircle className="text-red-500 flex-shrink-0" size={13} />
          <span className="text-xs font-medium text-slate-700 truncate">{label}</span>
        </div>
        {fp.error && <p className="text-[11px] text-red-500 ml-5 mt-0.5 leading-relaxed">{fp.error}</p>}
      </div>
    );
  }
  if (fp.status === "action_required") {
    return (
      <div className="py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <FiAlertTriangle className="text-amber-500 flex-shrink-0" size={13} />
          <span className="text-xs font-medium text-slate-700 truncate">{label}</span>
        </div>
        <p className="text-[11px] text-amber-600 ml-5 mt-0.5">Needs coordinate system</p>
      </div>
    );
  }
  return null;
};

export const TerminalPhase: React.FC<TerminalPhaseProps> = ({
  phase,
  uploadedCount = 0,
  skippedCount = 0,
  uploadDurationMs,
  errorCode,
  errorMessage,
  errorDetails,
  failedFileDetails = [],
  fileProgresses = [],
  usedBytes = 0,
  maxStorageGb = 0,
  onDismiss,
  onRetry,
  onManageAssets,
  onOpenCatalog,
}) => {
  const isQuota = errorCode === "STORAGE_QUOTA_EXCEEDED";
  const repFiles = buildRepresentativeFiles(fileProgresses);

  // --- 1. ACTION REQUIRED PHASE ---
  if (phase === "action_required") {
    const actionFiles = repFiles.filter(f => f.status === "action_required");
    const doneFiles = repFiles.filter(f => f.status === "completed" || f.status === "skipped");

    return (
      <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <FiAlertTriangle className="text-amber-600" size={16} />
            <span className="text-sm font-semibold text-amber-700">Action required</span>
          </div>
        </div>

        {repFiles.length > 0 && (
          <div className="ml-1 mb-3 divide-y divide-amber-100">
            {actionFiles.map((fp) => (
              <AssetSummaryCard key={fp.assetId || fp.filename} fp={fp} onOpenCatalog={onOpenCatalog} />
            ))}
            {doneFiles.map((fp) => (
              <AssetSummaryCard key={fp.assetId || fp.filename} fp={fp} />
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <Button size="sm" variant="flat" onPress={onDismiss} className="flex-1 h-8">
            Close
          </Button>
          <Button size="sm" color="danger" onPress={onOpenCatalog} className="flex-1 h-8">
            Open Data Catalog
          </Button>
        </div>
      </div>
    );
  }

  // --- 2. SUCCESS PHASE ---
  if (phase === "done") {
    return (
      <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <FiCheckCircle className="text-green-600" size={16} />
            <span className="text-sm font-semibold text-green-700">
              {uploadedCount > 0 ? "Upload complete" : "Files already existed"}
            </span>
          </div>
          {uploadDurationMs && (
            <span className="text-[11px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-medium tabular-nums">
              {formatMs(uploadDurationMs)}
            </span>
          )}
        </div>

        {repFiles.length > 0 && (
          <div className="ml-1 mb-3 divide-y divide-green-100">
            {repFiles.map((fp) => (
              <AssetSummaryCard key={fp.assetId || fp.filename} fp={fp} />
            ))}
          </div>
        )}

        {repFiles.length === 0 && (uploadedCount > 0 || skippedCount > 0) && (
          <p className="text-xs text-green-600 ml-6 mb-2">
            {uploadedCount > 0 && `${uploadedCount} file${uploadedCount !== 1 ? "s" : ""} uploaded`}
            {uploadedCount > 0 && skippedCount > 0 && " · "}
            {skippedCount > 0 && `${skippedCount} already existed (skipped)`}
          </p>
        )}

        <Button
          size="sm"
          onPress={onDismiss}
          className="w-full bg-green-600 hover:bg-green-700 text-white font-medium h-8"
        >
          Finish
        </Button>
      </div>
    );
  }

  // --- 3. FAILED PHASE ---
  if (phase === "failed") {
    const title = isQuota ? "Storage Limit Reached"
      : (errorCode ? ERROR_TITLES[errorCode] ?? "Upload failed" : "Upload failed");
    const failedReps = repFiles.filter(f => f.status === "failed");
    const detailedFailedMessages = failedReps
      .map((fp) => fp.error?.trim())
      .filter((msg): msg is string => Boolean(msg) && msg !== "Failed" && msg !== "Processing failed");
    const uniqueDetailedMessages = Array.from(new Set(detailedFailedMessages));
    const summaryMessage = isQuota
      ? `You are using ${formatBytes(errorDetails?.used_bytes || usedBytes)} of your ${maxStorageGb}GB limit. Please delete some files to continue.`
      : failedReps.length > 0
        ? uniqueDetailedMessages.length === 1
          ? uniqueDetailedMessages[0]
          : (failedReps.length === 1 ? "File validation failed." : "Some files failed validation.")
        : (errorMessage || "Something went wrong. Please try again or check your connection.");

    return (
      <div className={`p-3 border rounded-lg ${isQuota ? "bg-amber-50 border-amber-200" : "bg-red-50 border-red-200"}`}>
        <div className="flex items-center gap-2 mb-2">
          {isQuota
            ? <FiHardDrive className="text-amber-600" size={16} />
            : <FiXCircle className="text-red-600" size={16} />}
          <span className={`text-sm font-semibold ${isQuota ? "text-amber-700" : "text-red-700"}`}>
            {title}
          </span>
        </div>

        {isQuota ? (
          <p className="text-xs ml-6 mb-3 text-amber-600">{summaryMessage}</p>
        ) : (
          <>
            {failedReps.length > 0 && uniqueDetailedMessages.length === 1 && (
              <p className="text-xs ml-6 mb-3 text-red-600">{summaryMessage}</p>
            )}
            {failedReps.length > 0 ? (
              <div className="ml-1 mb-3 divide-y divide-red-100">
                {failedReps.map((fp) => (
                  <AssetSummaryCard key={fp.assetId || fp.filename} fp={fp} />
                ))}
              </div>
            ) : (
              <p className="text-xs ml-6 mb-3 text-red-600">{summaryMessage}</p>
            )}
          </>
        )}

        <div className="flex gap-2 ml-6">
          <Button
            size="sm"
            onPress={onDismiss}
            className={`flex-1 font-medium h-8 ${isQuota ? "bg-amber-600 hover:bg-amber-700" : "bg-red-600 hover:bg-red-700"} text-white`}
          >
            {isQuota ? "Dismiss" : "Adjust & Try Again"}
          </Button>
          {isQuota && (
            <Button
              size="sm"
              variant="bordered"
              onPress={onManageAssets}
              className="flex-1 border-amber-200 text-amber-700 h-8"
            >
              Manage Assets
            </Button>
          )}
        </div>
      </div>
    );
  }

  // --- 4. PARTIAL SUCCESS PHASE ---
  if (phase === "partial_success") {
    const succeededReps = repFiles.filter(f => f.status === "completed" || f.status === "skipped");
    const failedReps = repFiles.filter(f => f.status === "failed");

    return (
      <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <FiAlertCircle className="text-amber-600" size={16} />
            <span className="text-sm font-semibold text-amber-700">Partial upload</span>
          </div>
        </div>

        {repFiles.length > 0 && (
          <div className="ml-1 mb-3 divide-y divide-amber-100">
            {succeededReps.map((fp) => (
              <AssetSummaryCard key={fp.assetId || fp.filename} fp={fp} />
            ))}
            {failedReps.map((fp) => (
              <AssetSummaryCard key={fp.assetId || fp.filename} fp={fp} />
            ))}
          </div>
        )}

        {repFiles.length === 0 && (
          <p className="text-xs text-amber-700 ml-6 mb-2">
            {succeededReps.length} file(s) success, {failedReps.length} failed.
          </p>
        )}

        <div className="flex gap-2 ml-6">
          <Button size="sm" onPress={onDismiss} className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-medium h-8">
            Adjust & Try Again
          </Button>
          <Button size="sm" variant="bordered" onPress={onOpenCatalog} className="flex-1 border-amber-200 text-amber-700 h-8">
            View Catalog
          </Button>
        </div>
      </div>
    );
  }

  // --- 5. CANCELED PHASE ---
  if (phase === "canceled") {
    return (
      <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
        <div className="flex items-center gap-2 mb-3">
          <FiXCircle className="text-gray-500" size={16} />
          <span className="text-sm font-medium text-gray-600">Dataset upload canceled</span>
        </div>
        <Button
          size="sm"
          onPress={onDismiss}
          className="w-full bg-gray-500 hover:bg-gray-600 text-white font-medium h-8"
        >
          Clear All
        </Button>
      </div>
    );
  }

  return null;
};
