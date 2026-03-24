import React from "react";
import { Button } from "@heroui/react";
import { FiAlertCircle } from "react-icons/fi";
import type { FileProgress } from "../../../../types/upload.types";

interface PartialSuccessPhaseProps {
  fileProgresses: FileProgress[];
  failedFileDetails: FileProgress[];
  onRetry: () => void;
  onDismiss: () => void;
}

export const PartialSuccessPhase: React.FC<PartialSuccessPhaseProps> = ({
  fileProgresses,
  failedFileDetails,
  onRetry,
  onDismiss,
}) => {
  const succeededCount = fileProgresses.filter(f => f.status === "completed").length;
  const failedCount = failedFileDetails.length;

  return (
    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <FiAlertCircle className="text-amber-600" size={16} />
          <span className="text-sm font-semibold text-amber-700">Partial upload</span>
        </div>
      </div>
      <p className="text-xs text-amber-700 ml-6 mb-2">
        {succeededCount} file(s) success, {failedCount} failed.
      </p>
      {failedFileDetails.length > 0 && (
        <div className="ml-6 mb-2 bg-amber-50 border border-amber-200 rounded-md p-2">
          <p className="text-[11px] text-amber-700 font-semibold mb-1">Failed files</p>
          <ul className="space-y-1">
            {failedFileDetails.map((f) => (
              <li key={f.filename} className="text-[11px] text-amber-800">
                <span className="font-medium">{f.filename}</span>
                {f.error && <span className="text-amber-700"> — {f.error}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex gap-2 ml-6">
        <Button size="sm" onPress={onRetry} className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-medium h-8">
          Retry
        </Button>
        <Button size="sm" variant="bordered" onPress={onDismiss} className="flex-1 border-amber-200 text-amber-700 h-8">
          Dismiss
        </Button>
      </div>
    </div>
  );
};
