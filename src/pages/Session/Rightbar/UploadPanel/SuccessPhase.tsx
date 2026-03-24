import React from "react";
import { Button } from "@heroui/react";
import { FiCheckCircle } from "react-icons/fi";
import { formatMs } from "../../../../utils/uploadUtils";

interface SuccessPhaseProps {
  uploadedCount: number;
  skippedCount: number;
  uploadDurationMs: number | null;
  onDismiss: () => void;
}

export const SuccessPhase: React.FC<SuccessPhaseProps> = ({
  uploadedCount,
  skippedCount,
  uploadDurationMs,
  onDismiss,
}) => (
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
    {(uploadedCount > 0 || skippedCount > 0) && (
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
