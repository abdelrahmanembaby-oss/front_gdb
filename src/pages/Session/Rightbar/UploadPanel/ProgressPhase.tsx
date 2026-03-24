import React from "react";
import { Button } from "@heroui/react";
import { FiLoader } from "react-icons/fi";
import type { FileProgress } from "../../../../types/upload.types";
import { UploadProgress } from "./UploadProgress";

interface ProgressPhaseProps {
  phase: string;
  uploadPct: number;
  processingPct: number;
  fileProgresses: FileProgress[];
  isResuming: boolean;
  fileCount: number;
  buttonLabel: string;
  onCancel: () => void;
}

export const ProgressPhase: React.FC<ProgressPhaseProps> = ({
  phase,
  uploadPct,
  processingPct,
  fileProgresses,
  isResuming,
  fileCount,
  buttonLabel,
  onCancel,
}) => (
  <div className="mt-2">
    <div className="flex gap-2 mb-4">
      <Button isDisabled className="flex-1 bg-gray-300 text-white font-medium transition-colors">
        {phase === "preparing" ? "Preparing..." : buttonLabel}
      </Button>
      <Button
        onPress={onCancel}
        variant="bordered"
        className="flex-1 border-red-300 text-red-600 hover:bg-red-50"
      >
        Cancel
      </Button>
    </div>

    {phase === "preparing" && (
      <div className="flex flex-col items-center justify-center py-8 space-y-4">
        <FiLoader className="text-blue-500 animate-spin" size={32} />
        <p className="text-sm text-gray-600 font-medium">Preparing your upload...</p>
        <p className="text-xs text-gray-400 text-center px-4">
          Initializing {fileCount} {fileCount === 1 ? "file" : "files"}. This may take a moment.
        </p>
      </div>
    )}

    {isResuming && phase === "uploading" && (
      <div className="flex items-center gap-2 mb-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
        <span className="text-blue-500 text-sm">↻</span>
        <p className="text-xs text-blue-700">Resuming previous upload...</p>
      </div>
    )}

    {phase !== "preparing" && (
      <UploadProgress
        uploadPct={uploadPct}
        processingPct={processingPct}
        phase={phase}
        fileProgresses={fileProgresses}
      />
    )}
  </div>
);
