import React, { useState } from "react";
import type { UploadProgressProps, FileProgress } from "../../../../types/upload.types";
import { FiChevronDown, FiChevronUp, FiCheck, FiX, FiLoader, FiClock, FiLink } from "react-icons/fi";
import { MdDoneAll } from "react-icons/md";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import { Button } from "@heroui/react";

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

const FileProgressItem: React.FC<{ 
  file: FileProgress; 
  sessionId: string;
  onReconnect?: (filename: string) => void;
}> = ({ file, sessionId, onReconnect }) => {
  const pct = file.size > 0 ? Math.round((file.loaded / file.size) * 100) : 0;
  
  // Detect if handle is missing (orphaned after refresh)
  const isOrphaned = ["uploading", "processing", "pending"].includes(file.status) && 
                    UploadTaskManager.instance.isHandleMissing(sessionId, file.filename);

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
        <div className="flex-1 flex flex-col min-w-0">
          <span className="truncate text-gray-700 font-medium" title={file.filename}>
            {file.filename}
          </span>
          {isOrphaned && (
            <span className="text-[10px] text-amber-600 font-medium flex items-center gap-1">
              <FiLink size={10} /> Connection lost
            </span>
          )}
        </div>
        
        <div className="flex items-center gap-2 ml-auto">
          {isOrphaned ? (
            <Button
              size="sm"
              variant="flat"
              color="warning"
              className="h-6 min-w-0 px-2 text-[10px] font-bold"
              onPress={() => onReconnect?.(file.filename)}
            >
              Reconnect
            </Button>
          ) : (
            <>
              <span className="text-gray-400 whitespace-nowrap text-[11px]">
                {(file.status === "uploading" || file.status === "processing") ? `${formatBytes(file.loaded)} / ${formatBytes(file.size)}` : (file.status === "skipped" ? "Existing" : formatBytes(file.size))}
              </span>
              {(file.status === "uploading" || file.status === "processing") && (
                <span className={`${statusConfig.textColor} font-semibold w-9 text-right`}>{pct}%</span>
              )}
            </>
          )}
        </div>
      </div>
      
      {(file.status === "uploading" || file.status === "processing" || file.status === "completed" || file.status === "skipped" || file.status === "cancelled") && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 mt-2">
          <div
            className={`h-full ${statusConfig.barColor} transition-all duration-200 ease-out`}
            style={{ width: `${(file.status === "completed" || file.status === "skipped" || file.status === "cancelled") ? 100 : pct}%` }}
          />
        </div>
      )}
      {(file.status === "failed" || file.status === "cancelled") && file.error && (
        <p className="text-[11px] text-red-500 mt-1 truncate w-full" title={file.error}>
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
  if (phase === "processing") {
    // Show processing-specific messages
    if (uploadPct >= 100 && processingPct >= 100) return "Finalizing...";
    if (uploadPct >= 95) return "Processing files...";
    return `Processing ${completedCount} of ${totalCount} files...`;
  }

  if (phase === "uploading") {
    if (completedCount === 0 && uploadPct < 5) return "Starting upload...";
    if (uploadPct > 90 && uploadPct < 100) return "Finishing upload...";
    if (uploadPct >= 100) return "Upload complete, processing...";
    return `Uploading ${Math.min(completedCount + 1, totalCount)} of ${totalCount} files...`;
  }

  return "Preparing...";
};

export const UploadProgress: React.FC<UploadProgressProps & { 
  sessionId?: string;
  onReconnect?: (filename: string) => void;
}> = ({
  uploadPct,
  processingPct,
  phase,
  fileProgresses = [],
  sessionId,
  onReconnect,
}) => {
  const [expanded, setExpanded] = useState(true);
  const isUploading = phase === "uploading";
  const isProcessing = phase === "processing";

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
  const progressBarColor = (failedCount > 0 || cancelledCount > 0) ? "bg-amber-500" : "bg-blue-500";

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
              {failedCount > 0 || cancelledCount > 0 ? (
                <span className="text-amber-600">
                  {completedCount} uploaded, {failedCount + cancelledCount} stopped
                </span>
              ) : (
                <span>{`${completedCount} of ${totalCount} files uploaded`}</span>
              )}
            </span>
            {expanded ? <FiChevronUp size={14} /> : <FiChevronDown size={14} />}
          </button>
          {expanded && (
            <div className="px-3 max-h-44 overflow-y-auto overflow-x-hidden divide-y divide-gray-50 bg-white">
              {fileProgresses.map((file) => (
                <FileProgressItem 
                  key={file.filename} 
                  file={file} 
                  sessionId={sessionId || ""} 
                  onReconnect={onReconnect}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Processing phase indicator - Hidden from user to maintain 'Uploading' illusion */}
    </div>
  );
};
