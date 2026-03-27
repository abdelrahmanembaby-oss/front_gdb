import React from "react";
import { Button } from "@heroui/react";
import { FiHardDrive, FiXCircle } from "react-icons/fi";
import { formatBytes } from "../../../../utils/uploadUtils";
import type { FileProgress } from "../../../../types/upload.types";

interface FailedPhaseProps {
  errorCode: string | null;
  errorMessage: string | null;
  errorDetails: Record<string, any> | null;
  failedFileDetails: FileProgress[];
  usedBytes: number;
  maxStorageGb: number;
  onDismiss: () => void;
  onManageAssets: () => void;
}

const ERROR_TITLES: Record<string, string> = {
  no_crs: "Missing coordinate system",
  DATA_VALIDATION: "Data validation failed",
  PROCESSING_FAILED: "Processing failed",
  metadata_extraction_timeout: "Metadata extraction timed out",
};

export const FailedPhase: React.FC<FailedPhaseProps> = ({
  errorCode,
  errorMessage,
  errorDetails,
  failedFileDetails,
  usedBytes,
  maxStorageGb,
  onDismiss,
  onManageAssets,
}) => {
  const isQuota = errorCode === "STORAGE_QUOTA_EXCEEDED";
  const title = isQuota ? "Storage Limit Reached"
    : (errorCode ? ERROR_TITLES[errorCode] ?? "Upload failed" : "Upload failed");
  const hasFailedFiles = failedFileDetails.length > 0;
  const summaryMessage = isQuota
    ? `You are using ${formatBytes(errorDetails?.used_bytes || usedBytes)} of your ${maxStorageGb}GB limit. Please delete some files to continue.`
    : hasFailedFiles
      ? (failedFileDetails.length === 1 ? "File validation failed." : "Some files failed validation.")
      : (errorMessage || "Something went wrong. Please try again or check your connection.");
  const showFailedFiles = !isQuota && hasFailedFiles;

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

      <p className={`text-xs ml-6 mb-3 ${isQuota ? "text-amber-600" : "text-red-600"}`}>
        {summaryMessage}
      </p>

      {showFailedFiles && (
        <div className="ml-6 mb-3 bg-white/60 border border-red-100 rounded-md p-2">
          <p className="text-[11px] text-red-600 font-semibold mb-1">Failed files</p>
          <ul className="space-y-1">
            {failedFileDetails.map((f) => (
              <li key={f.filename} className="text-[11px] text-red-700">
                <span className="font-medium">{f.filename}</span>
                {f.error && <span className="text-red-500"> — {f.error}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex gap-2 ml-6">
        <Button
          size="sm"
          onPress={onDismiss}
          className={`flex-1 font-medium h-8 ${isQuota ? "bg-amber-600 hover:bg-amber-700" : "bg-red-600 hover:bg-red-700"} text-white`}
        >
          {isQuota ? "Dismiss" : "Clear & Retry"}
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
};
