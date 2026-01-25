import React, { useState } from "react";
import type { UploadProgressProps, FileProgress } from "../../../../types/upload.types";
import { FiChevronDown, FiChevronUp, FiCheck, FiX, FiLoader } from "react-icons/fi";

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

const FileProgressItem: React.FC<{ file: FileProgress }> = ({ file }) => {
  const pct = file.size > 0 ? Math.round((file.loaded / file.size) * 100) : 0;

  const statusIcon = {
    pending: <span className="text-gray-400 text-xs">⏳</span>,
    uploading: <FiLoader className="text-blue-500 animate-spin" size={12} />,
    completed: <FiCheck className="text-green-500" size={12} />,
    failed: <FiX className="text-red-500" size={12} />,
  }[file.status];

  const barColor = {
    pending: "bg-gray-300",
    uploading: "bg-blue-500",
    completed: "bg-green-500",
    failed: "bg-red-400",
  }[file.status];

  return (
    <div className="py-1.5">
      <div className="flex items-center gap-2 text-xs">
        {statusIcon}
        <span className="flex-1 truncate text-gray-700" title={file.filename}>
          {file.filename}
        </span>
        <span className="text-gray-500 whitespace-nowrap">
          {file.status === "uploading" && `${formatBytes(file.loaded)} / `}
          {formatBytes(file.size)}
        </span>
        {file.status === "uploading" && (
          <span className="text-blue-600 font-medium w-8 text-right">{pct}%</span>
        )}
      </div>
      {file.status === "uploading" && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-gray-200 mt-1">
          <div
            className={`h-full ${barColor} transition-all duration-150`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      {file.status === "failed" && file.error && (
        <p className="text-xs text-red-500 mt-0.5 truncate" title={file.error}>
          {file.error}
        </p>
      )}
    </div>
  );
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

  // Weighted calculation: 70% upload, 30% standardization/processing
  const totalProgress = Math.min(
    Math.round(uploadPct * 0.7 + (isProcessing ? processingPct * 0.3 : 0)),
    100
  );

  const showProgressBar =
    (isUploading || isProcessing) && totalProgress >= 0 && totalProgress <= 100;

  if (!showProgressBar) return null;

  const completedCount = fileProgresses.filter(f => f.status === "completed").length;
  const totalCount = fileProgresses.length;

  return (
    <div className="mt-4">
      {/* Overall progress */}
      <div className="mb-1 flex justify-between text-xs text-gray-600">
        <span>{isProcessing ? "Processing..." : "Uploading files..."}</span>
        <span>{totalProgress}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
        <div
          className="h-full bg-blue-500 transition-all duration-300"
          style={{ width: `${totalProgress}%` }}
        />
      </div>

      {/* Per-file progress (collapsible) */}
      {fileProgresses.length > 0 && isUploading && (
        <div className="mt-3 border border-gray-200 rounded-md overflow-hidden">
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 text-xs text-gray-600 transition-colors"
          >
            <span>
              {completedCount}/{totalCount} files uploaded
            </span>
            {expanded ? <FiChevronUp size={14} /> : <FiChevronDown size={14} />}
          </button>
          {expanded && (
            <div className="px-3 py-1 max-h-40 overflow-y-auto divide-y divide-gray-100">
              {fileProgresses.map((file) => (
                <FileProgressItem key={file.filename} file={file} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
