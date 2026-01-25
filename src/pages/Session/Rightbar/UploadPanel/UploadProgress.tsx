import React, { useState } from "react";
import type { UploadProgressProps, FileProgress } from "../../../../types/upload.types";
import { FiChevronDown, FiChevronUp, FiCheck, FiX, FiLoader, FiClock } from "react-icons/fi";

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

const FileProgressItem: React.FC<{ file: FileProgress }> = ({ file }) => {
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
    completed: {
      icon: <FiCheck className="text-green-600" size={12} />,
      barColor: "bg-green-500",
      textColor: "text-green-600",
    },
    failed: {
      icon: <FiX className="text-red-500" size={12} />,
      barColor: "bg-red-400",
      textColor: "text-red-600",
    },
  }[file.status] || {
    icon: <FiClock className="text-gray-400" size={12} />,
    barColor: "bg-gray-300",
    textColor: "text-gray-500",
  };

  return (
    <div className="py-2 first:pt-1 last:pb-1 w-full min-w-0">
      <div className="flex items-center gap-2 text-xs w-full min-w-0">
        <span className="flex-shrink-0">{statusConfig.icon}</span>
        <span className="flex-1 truncate text-gray-700 font-medium min-w-0" title={file.filename}>
          {file.filename}
        </span>
        <span className="text-gray-400 whitespace-nowrap text-[11px] flex-shrink-0 ml-auto">
          {file.status === "uploading" ? `${formatBytes(file.loaded)} / ${formatBytes(file.size)}` : formatBytes(file.size)}
        </span>
        {file.status === "uploading" && (
          <span className={`${statusConfig.textColor} font-semibold w-9 text-right flex-shrink-0`}>{pct}%</span>
        )}
      </div>
      {(file.status === "uploading" || file.status === "processing" || file.status === "completed") && (
        <div className="h-1 w-full max-w-[calc(100%-20px)] overflow-hidden rounded-full bg-gray-100 mt-1.5 ml-5">
          <div
            className={`h-full ${statusConfig.barColor} transition-all duration-200 ease-out`}
            style={{ width: `${file.status === "completed" ? 100 : pct}%` }}
          />
        </div>
      )}
      {file.status === "failed" && file.error && (
        <p className="text-[11px] text-red-500 mt-1 ml-5 truncate w-full" title={file.error}>
          {file.error}
        </p>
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
  if (isProcessing) {
    if (processingPct < 30) return "Optimizing files for map display...";
    if (processingPct < 70) return "Converting to cloud-optimized format...";
    if (processingPct < 95) return "Finalizing processing...";
    return "Almost done...";
  }

  if (phase === "uploading") {
    if (completedCount === 0 && uploadPct < 5) return "Starting upload...";
    if (completedCount === totalCount) return "Completing upload...";
    if (uploadPct > 90) return "Finishing up...";
    return `Uploading ${completedCount + 1} of ${totalCount} files...`;
  }

  return "Preparing...";
};

export const UploadProgress: React.FC<UploadProgressProps> = ({
  uploadPct,
  processingPct,
  phase,
  fileProgresses = [],
}) => {
  const [expanded, setExpanded] = useState(true);
  const isUploading = phase === "uploading";
  const isProcessing = phase === "processing";

  // The Manager now handles the 70/30 weighting logic internally.
  // We just show the uploadPct as the master progress.
  const totalProgress = uploadPct;

  const showProgressBar =
    (isUploading || isProcessing) && totalProgress >= 0 && totalProgress <= 100;

  if (!showProgressBar) return null;

  const completedCount = fileProgresses.filter(f => f.status === "completed").length;
  const failedCount = fileProgresses.filter(f => f.status === "failed").length;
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
  const progressBarColor = failedCount > 0 ? "bg-amber-500" : isProcessing ? "bg-indigo-500" : "bg-blue-500";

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

      {/* Per-file progress (collapsible) - visible during upload AND processing */}
      {fileProgresses.length > 0 && (isUploading || isProcessing) && (
        <div className="mt-3 border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm">
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50/80 hover:bg-gray-100/80 text-xs text-gray-600 transition-colors cursor-pointer"
          >
            <span className="font-medium">
              {failedCount > 0 ? (
                <span className="text-amber-600">
                  {completedCount} uploaded, {failedCount} failed
                </span>
              ) : (
                <span>{isProcessing ? "Optimizing files..." : `${completedCount} of ${totalCount} files uploaded`}</span>
              )}
            </span>
            {expanded ? <FiChevronUp size={14} /> : <FiChevronDown size={14} />}
          </button>
          {expanded && (
            <div className="px-3 max-h-44 overflow-y-auto overflow-x-hidden divide-y divide-gray-50 bg-white">
              {fileProgresses.map((file) => (
                <FileProgressItem key={file.filename} file={file} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Processing phase indicator */}
      {isProcessing && (
        <p className="mt-2 text-[11px] text-gray-500 flex items-center gap-1.5">
          <FiLoader className="animate-spin" size={10} />
          <span>Files are being optimized for fast map rendering</span>
        </p>
      )}
    </div>
  );
};
