import React, { useMemo, useState } from "react";
import type { FileProgress, UploadPhase } from "../../../../types/upload.types";
import { FiChevronDown, FiChevronUp, FiCheck, FiX, FiLoader, FiClock, FiLayers, FiAlertTriangle } from "react-icons/fi";
import { MdDoneAll } from "react-icons/md";
import { Button } from "@heroui/react";
import { calculateProcessingProgressPerAsset } from "../../../../utils/uploadProgress";
import { formatBytes, deriveDatasetLabel } from "../../../../utils/uploadUtils";

const FileProgressItem: React.FC<{
  file: FileProgress;
}> = ({ file }) => {
  const pct = file.size > 0 ? Math.round((file.loaded / file.size) * 100) : 0;

  const statusConfig = {
    pending: {
      icon: <FiClock className="text-gray-400" size={12} />,
      barColor: "bg-gray-300",
      textColor: "text-gray-500",
    },
    uploading: {
      icon: <FiLoader className="text-blue-500 animate-spin" size={12} />,
      barColor: "bg-blue-500",
      textColor: "text-blue-600",
    },
    processing: {
      icon: <FiLoader className="text-indigo-500 animate-spin" size={12} />,
      barColor: "bg-indigo-500",
      textColor: "text-indigo-600",
    },
    action_required: {
      icon: <FiAlertTriangle className="text-rose-500" size={12} />,
      barColor: "bg-rose-400",
      textColor: "text-rose-600",
    },
    completed: {
      icon: <FiCheck className="text-green-600" size={12} />,
      barColor: "bg-green-500",
      textColor: "text-green-600",
    },
    skipped: {
      icon: <MdDoneAll className="text-emerald-500" size={14} />,
      barColor: "bg-emerald-400",
      textColor: "text-emerald-600",
    },
    failed: {
      icon: <FiX className="text-red-500" size={12} />,
      barColor: "bg-red-400",
      textColor: "text-red-600",
    },
    cancelled: {
      icon: <FiX className="text-amber-500" size={12} />,
      barColor: "bg-amber-300",
      textColor: "text-amber-600",
    },
  }[file.status] || {
    icon: <FiClock className="text-gray-400" size={12} />,
    barColor: "bg-gray-300",
    textColor: "text-gray-500",
  };

  return (
    <div className="py-2.5 first:pt-1 last:pb-1 w-full min-w-0">
      <div className="flex items-center gap-2 text-xs w-full min-w-0">
        <span className="flex-shrink-0">{statusConfig.icon}</span>
        <span className="flex-1 truncate text-gray-700 font-medium" title={file.filename}>
          {file.filename}
        </span>
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-gray-400 whitespace-nowrap text-[11px]">
            {(file.status === "uploading" || file.status === "processing") ? `${formatBytes(file.loaded)} / ${formatBytes(file.size)}` : (file.status === "skipped" ? "Existing" : formatBytes(file.size))}
          </span>
          {(file.status === "uploading" || file.status === "processing") && (
            <span className={`${statusConfig.textColor} font-semibold w-9 text-right`}>{pct}%</span>
          )}
        </div>
      </div>
      
      {(file.status === "uploading" || file.status === "processing" || file.status === "completed" || file.status === "skipped" || file.status === "cancelled" || file.status === "action_required" || file.status === "failed") && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 mt-2">
          <div
            className={`h-full ${statusConfig.barColor} transition-all duration-200 ease-out`}
            style={{ width: `${(file.status === "completed" || file.status === "skipped" || file.status === "cancelled" || file.status === "action_required" || file.status === "failed") ? 100 : pct}%` }}
          />
        </div>
      )}
      {(file.status === "failed" || file.status === "cancelled" || file.status === "action_required") && file.error && (
        <p className="text-[11px] text-red-500 mt-1 leading-relaxed" title={file.error}>
          {file.error}
        </p>
      )}
    </div>
  );
};

type AssetGroup = {
  assetId: string;
  label: string;
  files: FileProgress[];
  loaded: number;
  size: number;
  status: FileProgress["status"];
};

const statusRank: Record<FileProgress["status"], number> = {
  failed: 8,
  action_required: 7,
  cancelled: 6,
  processing: 5,
  uploading: 4,
  pending: 3,
  completed: 2,
  skipped: 1,
};

const buildAssetGroups = (fileProgresses: FileProgress[]): AssetGroup[] => {
  const grouped = new Map<string, FileProgress[]>();

  fileProgresses.forEach((file) => {
    const key = file.assetId || `file:${file.filename}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(file);
  });

  return Array.from(grouped.entries()).map(([assetId, files]) => {
    const lead = files.find((file) => file.isWeighted) || files[0];
    const loaded = files.reduce((sum, file) => sum + file.loaded, 0);
    const size = files.reduce((sum, file) => sum + file.size, 0);
    const status = files.reduce((current, file) => {
      return statusRank[file.status] > statusRank[current] ? file.status : current;
    }, files[0]?.status || "pending");

    return {
      assetId,
      label: deriveDatasetLabel(lead),
      files,
      loaded,
      size,
      status,
    };
  });
};

const AssetProgressItem: React.FC<{ asset: AssetGroup; onCancel?: (assetId: string) => void }> = ({ asset, onCancel }) => {
  const [expanded, setExpanded] = useState(asset.files.length > 1);
  const pct = asset.size > 0 ? Math.round((asset.loaded / asset.size) * 100) : 0;
  const failedOrStopped = asset.files.filter((file) => ["failed", "cancelled", "action_required"].includes(file.status)).length;
  const canExpand = asset.files.length > 1;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className={`w-full px-3 py-2.5 text-left transition-colors ${canExpand ? "hover:bg-slate-50" : ""}`}>
        <div className="flex items-start gap-2">
          <div className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-500">
            <FiLayers size={13} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-800" title={asset.label}>
                {asset.label}
              </p>
              {onCancel && ["uploading", "pending", "processing"].includes(asset.status) && (
                <button
                  type="button"
                  onClick={() => onCancel(asset.assetId)}
                  className="ml-auto inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-100 hover:text-rose-700 transition-colors"
                  title="Cancel this dataset"
                  aria-label={`Cancel ${asset.label}`}
                >
                  <FiX size={13} />
                  <span>Cancel</span>
                </button>
              )}
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-3 text-[11px] text-slate-500">
              <span>
                {asset.files.length} {asset.files.length === 1 ? "file" : "files"}
                {failedOrStopped > 0 ? `, ${failedOrStopped} stopped` : ""}
              </span>
              <div className="flex items-center gap-2">
                <span className="tabular-nums">
                  {["uploading", "processing"].includes(asset.status)
                    ? `${formatBytes(asset.loaded)} / ${formatBytes(asset.size)}`
                    : formatBytes(asset.size)}
                </span>
                {canExpand && (
                  <button
                    type="button"
                    onClick={() => setExpanded((current) => !current)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                    aria-expanded={expanded}
                    aria-label={expanded ? `Collapse ${asset.label} files` : `Expand ${asset.label} files`}
                    title={expanded ? "Hide files" : "Show files"}
                  >
                    <span>{expanded ? "Hide files" : "Show files"}</span>
                    {expanded ? <FiChevronUp size={14} /> : <FiChevronDown size={14} />}
                  </button>
                )}
              </div>
            </div>
            {(asset.status === "failed" || asset.status === "action_required") && (() => {
              const errFile = asset.files.find(f => ["failed", "action_required"].includes(f.status));
              return errFile?.error ? (
                <p className="text-[11px] text-red-500 mt-0.5 truncate" title={errFile.error}>
                  {errFile.error}
                </p>
              ) : null;
            })()}
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full transition-all duration-200 ease-out ${
                    asset.status === "failed"
                      ? "bg-red-400"
                      : asset.status === "cancelled"
                        ? "bg-amber-300"
                        : asset.status === "action_required"
                          ? "bg-rose-400"
                        : asset.status === "completed" || asset.status === "skipped"
                          ? "bg-green-500"
                          : asset.status === "processing"
                            ? "bg-indigo-500"
                            : "bg-blue-500"
                  }`}
                  style={{ width: `${["completed", "skipped", "cancelled", "action_required", "failed"].includes(asset.status) ? 100 : pct}%` }}
                />
              </div>
              <span className="w-10 text-right text-[11px] font-semibold tabular-nums text-slate-600">
                {pct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-100 px-3 pb-2 bg-slate-50/50">
          {asset.files.map((file) => (
            <FileProgressItem key={`${asset.assetId}:${file.filename}`} file={file} />
          ))}
        </div>
      )}
    </div>
  );
};

const getStatusMessage = (
  phase: string,
  isProcessing: boolean,
  totalPct: number,
  processingPct: number,
  completedCount: number,
  totalCount: number
): string => {
  if (phase === "processing") {
    if (processingPct >= 100) return "Finalizing...";
    return "Processing dataset...";
  }

  if (phase === "action_required") {
    return "Upload needs your input before it can finish.";
  }

  if (phase === "uploading") {
    if (completedCount === 0 && totalPct < 5) return "Starting upload...";
    if (totalPct >= 100) return "Upload complete, processing...";
    return `Uploading ${Math.min(completedCount + 1, totalCount)} of ${totalCount} files...`;
  }

  return "Preparing...";
};

export interface UploadProgressProps {
  uploadPct: number;
  processingPct: number;
  phase: UploadPhase;
  fileProgresses: FileProgress[];
  isResuming: boolean;
  fileCount: number;
  buttonLabel: string;
  onCancel: () => void;
  onCancelAsset?: (assetId: string) => void;
}

export const UploadProgress: React.FC<UploadProgressProps> = ({
  uploadPct,
  processingPct,
  phase,
  fileProgresses = [],
  isResuming,
  fileCount,
  buttonLabel,
  onCancel,
  onCancelAsset,
}) => {
  const isUploading = phase === "uploading";
  const isProcessing = phase === "processing";
  const assetGroups = useMemo(() => buildAssetGroups(fileProgresses), [fileProgresses]);

  // Calculate total progress based on phase
  const totalProgress = uploadPct;

  const completedCount = fileProgresses.filter(f => ["completed", "skipped", "processing"].includes(f.status)).length;
  const failedCount = fileProgresses.filter(f => f.status === "failed").length;
  const actionRequiredCount = fileProgresses.filter(f => f.status === "action_required").length;
  const cancelledCount = fileProgresses.filter(f => f.status === "cancelled").length;
  const totalCount = fileProgresses.length;

  const statusMessage = getStatusMessage(
    phase,
    isProcessing,
    totalProgress,
    processingPct,
    completedCount,
    totalCount
  );

  // Determine progress bar color based on state
  const progressBarColor =
    actionRequiredCount > 0 ? "bg-rose-500" :
    (failedCount > 0 || cancelledCount > 0) ? "bg-amber-500" : "bg-blue-500";

  return (
    <div className="mt-2">
      {/* 🚀 Header Action Buttons (Merged from ProgressPhase) */}
      <div className="flex gap-2 mb-4">
        <Button isDisabled className="flex-1 bg-gray-300 text-white font-medium transition-colors">
          {phase === "preparing" ? "Preparing..." : buttonLabel}
        </Button>
        <Button
          onPress={onCancel}
          variant="bordered"
          className="flex-1 border-red-300 text-red-600 hover:bg-red-50"
        >
          Cancel Upload
        </Button>
      </div>

      {/* 🚀 Preparing State View */}
      {phase === "preparing" && (
        <div className="flex flex-col items-center justify-center py-8 space-y-4">
          <FiLoader className="text-blue-500 animate-spin" size={32} />
          <p className="text-sm text-gray-600 font-medium">Preparing your upload...</p>
          <p className="text-xs text-gray-400 text-center px-4">
            Initializing {fileCount} {fileCount === 1 ? "file" : "files"} for this dataset upload. This may take a moment.
          </p>
        </div>
      )}

      {/* 🚀 Resume Alert */}
      {isResuming && phase === "uploading" && (
        <div className="flex items-center gap-2 mb-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
          <span className="text-blue-500 text-sm">↻</span>
          <p className="text-xs text-blue-700">Resuming previous upload...</p>
        </div>
      )}

      {/* 🚀 Progress Percentage & Main Bar */}
      {phase !== "preparing" && totalProgress >= 0 && (
        <>
          <div className="mb-2 flex justify-between items-center text-xs">
            <span className="text-gray-600 font-medium">{statusMessage}</span>
            <span className="text-gray-500 tabular-nums">{totalProgress}%</span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className={`h-full ${progressBarColor} transition-all duration-300 ease-out`}
              style={{ width: `${totalProgress}%` }}
            />
          </div>
        </>
      )}

      {/* 🚀 Nested File Groups */}
      {assetGroups.length > 0 && phase !== "preparing" && (isUploading || isProcessing) && (
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">
              {assetGroups.length} {assetGroups.length === 1 ? "dataset" : "datasets"} in this upload
            </span>
            {(failedCount > 0 || cancelledCount > 0 || actionRequiredCount > 0) && (
              <span className={actionRequiredCount > 0 ? "text-rose-600" : "text-amber-600"}>
                {failedCount + cancelledCount + actionRequiredCount} need attention
              </span>
            )}
          </div>
          <div className="space-y-3">
            {assetGroups.map((asset) => (
              <AssetProgressItem key={asset.assetId} asset={asset} onCancel={onCancelAsset} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
