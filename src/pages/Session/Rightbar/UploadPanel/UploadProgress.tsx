import React from "react";
import type { UploadProgressProps } from "../../../../types/upload.types";

export const UploadProgress: React.FC<UploadProgressProps> = ({
  uploadPct,
  processingPct,
  phase,
}) => {
  const isUploading = phase === "uploading";
  const isProcessing = phase === "processing";

  // Weighted calculation: 70% upload, 30% standardization/processing
  const totalProgress = Math.min(
    Math.round(uploadPct * 0.7 + (isProcessing ? processingPct * 0.3 : 0)),
    100
  );

  const showProgressBar =
    (isUploading || isProcessing) && totalProgress > 0 && totalProgress <= 100;

  if (!showProgressBar) return null;

  return (
    <div className="mt-4">
      <div className="mb-1 flex justify-between text-xs text-gray-600">
        <span>Uploading files...</span>
        <span>{totalProgress}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
        <div
          className="h-full bg-blue-500 transition-all duration-300"
          style={{ width: `${totalProgress}%` }}
        />
      </div>
    </div>
  );
};
