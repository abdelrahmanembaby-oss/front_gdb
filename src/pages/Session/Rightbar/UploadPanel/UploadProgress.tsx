import React, { useMemo, useState } from "react";
import type { UploadProgressProps, FileProgress } from "../../../../types/upload.types";
import { FiChevronDown, FiChevronUp, FiCheck, FiX, FiLoader, FiClock, FiLayers, FiAlertTriangle } from "react-icons/fi";
import { MdDoneAll } from "react-icons/md";

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

const deriveDatasetLabel = (file: FileProgress): string => {
  const name = file.filename || "Untitled dataset";
  const lower = name.toLowerCase();
  if (lower.endsWith(".aux.xml")) {
    return name.slice(0, -8);
  }
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
};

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
      
      {(file.status === "uploading" || file.status === "processing" || file.status === "completed" || file.status === "skipped" || file.status === "cancelled" || file.status === "action_required") && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 mt-2">
          <div
            className={`h-full ${statusConfig.barColor} transition-all duration-200 ease-out`}
            style={{ width: `${(file.status === "completed" || file.status === "skipped" || file.status === "cancelled" || file.status === "action_required") ? 100 : pct}%` }}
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

const assetStatusMeta: Record<FileProgress["status"], { text: string; chip: string }> = {
  pending: { text: "Queued", chip: "bg-gray-100 text-gray-600" },
  uploading: { text: "Uploading", chip: "bg-blue-50 text-blue-600" },
  processing: { text: "Finishing Upload", chip: "bg-indigo-50 text-indigo-600" },
  action_required: { text: "Needs CRS", chip: "bg-rose-50 text-rose-600" },
  completed: { text: "Uploaded", chip: "bg-green-50 text-green-600" },
  skipped: { text: "Already Uploaded", chip: "bg-emerald-50 text-emerald-600" },
  failed: { text: "Failed", chip: "bg-red-50 text-red-600" },
  cancelled: { text: "Cancelled", chip: "bg-amber-50 text-amber-600" },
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

const AssetProgressItem: React.FC<{ asset: AssetGroup }> = ({ asset }) => {
  const [expanded, setExpanded] = useState(asset.files.length > 1);
  const pct = asset.size > 0 ? Math.round((asset.loaded / asset.size) * 100) : 0;
  const meta = assetStatusMeta[asset.status];
  const failedOrStopped = asset.files.filter((file) => ["failed", "cancelled", "action_required"].includes(file.status)).length;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-3 py-3 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-start gap-2">
          <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
            <FiLayers size={14} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-800" title={asset.label}>
                {asset.label}
              </p>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.chip}`}>
                {meta.text}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3 text-[11px] text-slate-500">
              <span>
                {asset.files.length} {asset.files.length === 1 ? "file" : "files"}
                {failedOrStopped > 0 ? `, ${failedOrStopped} stopped` : ""}
              </span>
              <span className="tabular-nums">
                {["uploading", "processing"].includes(asset.status)
                  ? `${formatBytes(asset.loaded)} / ${formatBytes(asset.size)}`
                  : formatBytes(asset.size)}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3">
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
                  style={{ width: `${["completed", "skipped", "cancelled", "action_required"].includes(asset.status) ? 100 : pct}%` }}
                />
              </div>
              <span className="w-10 text-right text-[11px] font-semibold tabular-nums text-slate-600">
                {pct}%
              </span>
              {asset.files.length > 1 && (expanded ? <FiChevronUp size={14} /> : <FiChevronDown size={14} />)}
            </div>
          </div>
        </div>
      </button>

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

/** Get human-readable status message based on phase and progress */
const getStatusMessage = (
  phase: string,
  isProcessing: boolean,
  uploadPct: number,
  processingPct: number,
  completedCount: number,
  totalCount: number
): string => {
  if (phase === "processing") {
    // Show processing-specific messages
    if (uploadPct >= 100 && processingPct >= 100) return "Finalizing...";
    if (uploadPct >= 95) return "Processing files...";
    return `Processing ${completedCount} of ${totalCount} files...`;
  }

  if (phase === "action_required") {
    return "Upload needs your input before it can finish.";
  }

  if (phase === "uploading") {
    if (completedCount === 0 && uploadPct < 5) return "Starting upload...";
    if (uploadPct > 90 && uploadPct < 100) return "Finishing upload...";
    if (uploadPct >= 100) return "Upload complete, processing...";
    return `Uploading ${Math.min(completedCount + 1, totalCount)} of ${totalCount} files...`;
  }

  return "Preparing...";
};

export const UploadProgress: React.FC<UploadProgressProps> = ({
  uploadPct,
  processingPct,
  phase,
  fileProgresses = [],
}) => {
  const isUploading = phase === "uploading";
  const isProcessing = phase === "processing";
  const assetGroups = useMemo(() => buildAssetGroups(fileProgresses), [fileProgresses]);

  // Calculate total progress based on phase
  // The Manager handles 70/30 weighting internally via file.loaded updates,
  // so uploadPct already reflects processing progress for weighted files.
  // We use uploadPct as the source of truth for overall progress.
  const totalProgress = uploadPct;

  const showProgressBar =
    (isUploading || isProcessing) && totalProgress >= 0 && totalProgress <= 100;

  if (!showProgressBar) return null;

  const completedCount = fileProgresses.filter(f => f.status === "completed" || f.status === "skipped").length;
  const failedCount = fileProgresses.filter(f => f.status === "failed").length;
  const actionRequiredCount = fileProgresses.filter(f => f.status === "action_required").length;
  const cancelledCount = fileProgresses.filter(f => f.status === "cancelled").length;
  const totalCount = fileProgresses.length;

  const statusMessage = getStatusMessage(
    phase,
    isProcessing,
    uploadPct,
    processingPct,
    completedCount,
    totalCount
  );

  // Determine progress bar color based on state
  // Keep it blue even during processing to look like a single upload task
  const progressBarColor =
    actionRequiredCount > 0 ? "bg-rose-500" :
    (failedCount > 0 || cancelledCount > 0) ? "bg-amber-500" : "bg-blue-500";

  return (
    <div className="mt-4">
      {/* Status message and percentage */}
      <div className="mb-2 flex justify-between items-center text-xs">
        <span className="text-gray-600 font-medium">{statusMessage}</span>
        <span className="text-gray-500 tabular-nums">{totalProgress}%</span>
      </div>

      {/* Main progress bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full ${progressBarColor} transition-all duration-300 ease-out`}
          style={{ width: `${totalProgress}%` }}
        />
      </div>

      {/* Per-dataset progress with nested file detail */}
      {assetGroups.length > 0 && (isUploading || isProcessing) && (
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">
              {assetGroups.length} {assetGroups.length === 1 ? "dataset" : "datasets"} in this upload
            </span>
            {failedCount > 0 || cancelledCount > 0 || actionRequiredCount > 0 ? (
              <span className={actionRequiredCount > 0 ? "text-rose-600" : "text-amber-600"}>
                {failedCount + cancelledCount + actionRequiredCount} files need attention
              </span>
            ) : (
              <span>{completedCount} of {totalCount} files uploaded</span>
            )}
          </div>
          <div className="space-y-3">
            {assetGroups.map((asset) => (
              <AssetProgressItem key={asset.assetId} asset={asset} />
            ))}
          </div>
        </div>
      )}

      {/* Processing phase indicator - Hidden from user to maintain 'Uploading' illusion */}
    </div>
  );
};
