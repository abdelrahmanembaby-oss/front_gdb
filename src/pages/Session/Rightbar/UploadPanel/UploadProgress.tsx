import React, { useMemo } from "react";
import type { FileProgress, UploadPhase } from "../../../../types/upload.types";
import { FiChevronDown, FiChevronUp, FiCheck, FiX, FiLoader, FiClock, FiLayers, FiAlertTriangle } from "react-icons/fi";
import { MdDoneAll } from "react-icons/md";
import { Button } from "@heroui/react";
import { useBridgeProgress, type AssetGroup } from "../../../../hooks/useBridgeProgress";
import { formatBytes } from "../../../../utils/uploadUtils";

const FileProgressItem: React.FC<{
  file: FileProgress;
  displayPct: number;
}> = ({ file, displayPct }) => {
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
  }[file.status] ?? {
    icon: <FiClock className="text-gray-400" size={12} />,
    barColor: "bg-gray-300",
    textColor: "text-gray-500",
  };

  const isActive = file.status === "uploading" || file.status === "processing";
  const isTerminal = ["completed", "skipped", "cancelled", "action_required", "failed"].includes(file.status);
  const barWidth = isTerminal ? 100 : displayPct;

  return (
    <div className="py-2.5 first:pt-1 last:pb-1 w-full min-w-0">
      <div className="flex items-center gap-2 text-xs w-full min-w-0">
        <span className="flex-shrink-0">{statusConfig.icon}</span>
        <span className="flex-1 truncate text-gray-700 font-medium" title={file.filename}>
          {file.filename}
        </span>
        <div className="flex items-center gap-2 ml-auto">
          {/* Byte-based progress display disabled for now.
          <span className="text-gray-400 whitespace-nowrap text-[11px]">
            {file.status === "skipped"
              ? "Existing"
              : ["uploading", "processing"].includes(file.status)
                ? (file.size > 0 ? `${formatBytes(displayLoaded)} / ${formatBytes(file.size)}` : "Processing...")
                : (file.size > 0 ? formatBytes(file.size) : "Processing...")}
          </span>
          */}
          {isActive && (
            <span className={`${statusConfig.textColor} font-semibold w-9 text-right`}>{displayPct}%</span>
          )}
        </div>
      </div>

      {(isActive || isTerminal) && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 mt-2">
          <div
            className={`h-full ${statusConfig.barColor} transition-all duration-200 ease-out`}
            style={{ width: `${barWidth}%` }}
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

const AssetProgressItem: React.FC<{
  asset: AssetGroup;
  displayPctByFile: Record<string, number>;
  onCancel?: (assetId: string) => void;
}> = ({ asset, displayPctByFile, onCancel }) => {
  const [expanded, setExpanded] = React.useState(asset.files.length > 1);
  const { displayPct } = asset;
  const failedOrStopped = asset.files.filter((f) => ["failed", "cancelled", "action_required"].includes(f.status)).length;
  const canExpand = asset.files.length > 1;
  const isTerminal = ["completed", "skipped", "cancelled", "action_required", "failed"].includes(asset.status);
  const barWidth = isTerminal ? 100 : displayPct;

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
                </button>
              )}
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-3 text-[11px] text-slate-500">
              <span>
                {asset.files.length} {asset.files.length === 1 ? "file" : "files"}
                {failedOrStopped > 0 ? `, ${failedOrStopped} stopped` : ""}
              </span>
              <div className="flex items-center gap-2">
                {/* Byte-based progress display disabled for now.
                <span className="tabular-nums">
                  {asset.status === "skipped"
                    ? "Existing"
                    : ["uploading", "processing"].includes(asset.status)
                      ? (asset.size > 0 ? `${formatBytes(displayLoaded)} / ${formatBytes(asset.size)}` : "Processing...")
                      : (asset.size > 0 ? formatBytes(asset.size) : "Processing...")}
                </span>
                */}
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
                  style={{ width: `${barWidth}%` }}
                />
              </div>
              <span className="w-10 text-right text-[11px] font-semibold tabular-nums text-slate-600">
                {displayPct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-100 px-3 pb-2 bg-slate-50/50">
          {asset.files.map((file) => {
            const key = asset.assetId ? `${asset.assetId}:${file.filename}` : file.filename;
            return (
              <FileProgressItem
                key={key}
                file={file}
                displayPct={displayPctByFile[key] ?? 0}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

const getStatusMessage = (
  phase: string,
  processingPct: number,
  completedCount: number,
  totalCount: number,
  totalProgress: number,
): string => {
  if (phase === "processing") {
    if (processingPct >= 100) return "Finalizing...";
    return "Processing dataset...";
  }
  if (phase === "action_required") {
    return "Upload needs your input before it can finish.";
  }
  if (phase === "uploading") {
    if (completedCount === 0 && totalProgress < 5) return "Starting upload...";
    if (totalProgress >= 70) return "Upload complete, processing...";
    return `Uploading ${Math.min(completedCount + 1, totalCount)} of ${totalCount} files...`;
  }
  return "Preparing...";
};

export interface UploadProgressProps {
  uploadPct: number;
  processingPct: number;
  phase: UploadPhase;
  fileProgresses: FileProgress[];
  uploadTimeWarning?: {
    kind: string;
    count: number;
  } | null;
  taskProgresses?: Record<string, number>;
  taskStatuses?: Record<string, string>;
  taskMeta?: Record<string, { assetId?: string; name?: string }>;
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
  uploadTimeWarning = null,
  taskProgresses = {},
  taskStatuses = {},
  taskMeta = {},
  isResuming,
  fileCount,
  buttonLabel,
  onCancel,
  onCancelAsset,
}) => {
  const isUploading = phase === "uploading";
  const isProcessing = phase === "processing";

  const { displayedAssetGroups, displayPctByFile } = useBridgeProgress({
    fileProgresses,
    taskMeta,
    taskProgresses,
    taskStatuses,
    isProcessing,
  });

  // Overall progress: average of per-asset display pcts
  const totalProgress = useMemo(() => {
    if (displayedAssetGroups.length === 0) return uploadPct;
    const sum = displayedAssetGroups.reduce((acc, a) => acc + a.displayPct, 0);
    return Math.round(sum / displayedAssetGroups.length);
  }, [displayedAssetGroups, uploadPct]);

  const completedCount = fileProgresses.filter(f => ["completed", "skipped", "processing"].includes(f.status)).length;
  const failedCount = fileProgresses.filter(f => f.status === "failed").length;
  const actionRequiredCount = fileProgresses.filter(f => f.status === "action_required").length;
  const cancelledCount = fileProgresses.filter(f => f.status === "cancelled").length;
  const totalCount = fileProgresses.length;

  const statusMessage = getStatusMessage(phase, processingPct, completedCount, totalCount, totalProgress);

  const progressBarColor =
    actionRequiredCount > 0 ? "bg-rose-500" :
    (failedCount > 0 || cancelledCount > 0) ? "bg-amber-500" : "bg-blue-500";

  return (
    <div className="mt-2">
      {/* Header Action Buttons */}
      <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-50">
        {phase === "preparing" && (
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            Initializing...
          </span>
        )}
        <Button
          onPress={onCancel}
          variant="light"
          size="sm"
          startContent={<FiX size={14} />}
          className="text-red-500 hover:bg-red-50 h-8 px-2 font-medium"
        >
          Cancel All
        </Button>
      </div>

      {/* Preparing State */}
      {phase === "preparing" && (
        <div className="flex flex-col items-center justify-center py-10 space-y-4 animate-in fade-in duration-500">
          <div className="relative">
            <FiLoader className="text-blue-500 animate-spin" size={32} />
            <div className="absolute inset-0 bg-blue-100/20 blur-xl rounded-full" />
          </div>
          <div className="text-center space-y-1">
            <p className="text-sm text-gray-700 font-semibold">Preparing your files</p>
            <p className="text-[11px] text-gray-400 max-w-[180px] mx-auto leading-relaxed">
              Setting up {fileCount} {fileCount === 1 ? "file" : "files"} for upload. Please don't close this panel.
            </p>
          </div>
        </div>
      )}

      {/* Resume Alert */}
      {isResuming && phase === "uploading" && (
        <div className="flex items-center gap-2 mb-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
          <span className="text-blue-500 text-sm">↻</span>
          <p className="text-xs text-blue-700">Resuming previous upload...</p>
        </div>
      )}

      {/* Overall Progress Bar */}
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

      {uploadTimeWarning && (isUploading || isProcessing) && (
        <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 shadow-sm">
          <FiClock className="mt-0.5 flex-shrink-0 text-amber-600" size={14} />
          <p className="text-[11px] leading-relaxed text-amber-800">
            <span className="font-semibold">
              {uploadTimeWarning.count === 1 ? "This file is large." : "These files are large."}
            </span>{" "}
            <span className="text-amber-700">Upload may take a while.</span>
          </p>
        </div>
      )}

      {/* Per-Asset Cards */}
      {displayedAssetGroups.length > 0 && phase !== "preparing" && (isUploading || isProcessing) && (
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">
              {displayedAssetGroups.length} {displayedAssetGroups.length === 1 ? "dataset" : "datasets"} in this upload
            </span>
            {(failedCount > 0 || cancelledCount > 0 || actionRequiredCount > 0) && (
              <span className={actionRequiredCount > 0 ? "text-rose-600" : "text-amber-600"}>
                {failedCount + cancelledCount + actionRequiredCount} need attention
              </span>
            )}
          </div>
          <div className="space-y-3">
            {displayedAssetGroups.map((asset) => (
              <AssetProgressItem
                key={asset.assetId}
                asset={asset}
                displayPctByFile={displayPctByFile}
                onCancel={onCancelAsset}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
