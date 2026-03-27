import React from "react";
import { Button } from "@heroui/react";
import { FiLoader, FiAlertCircle } from "react-icons/fi";
import type { FileProgress } from "../../../../types/upload.types";
import { UploadProgress } from "./UploadProgress";

interface ProgressPhaseProps {
  phase: string;
  uploadPct: number;
  processingPct: number;
  fileProgresses: FileProgress[];
  failedFiles: FileProgress[];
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
  failedFiles,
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
        Cancel Upload
      </Button>
    </div>

    {phase === "preparing" && (
      <div className="flex flex-col items-center justify-center py-8 space-y-4">
        <FiLoader className="text-blue-500 animate-spin" size={32} />
        <p className="text-sm text-gray-600 font-medium">Preparing your upload...</p>
        <p className="text-xs text-gray-400 text-center px-4">
          Initializing {fileCount} {fileCount === 1 ? "file" : "files"} for this dataset upload. This may take a moment.
        </p>
      </div>
    )}

    {isResuming && phase === "uploading" && (
      <div className="flex items-center gap-2 mb-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
        <span className="text-blue-500 text-sm">↻</span>
        <p className="text-xs text-blue-700">Resuming previous upload...</p>
      </div>
    )}

    {failedFiles.length > 0 && phase !== "preparing" && (
      <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded-lg">
        <div className="flex items-center gap-1.5 mb-1.5">
          <FiAlertCircle className="text-red-500 flex-shrink-0" size={13} />
          <p className="text-xs font-semibold text-red-700">
            {failedFiles.length === 1
              ? "1 file could not be processed"
              : `${failedFiles.length} files could not be processed`}
          </p>
        </div>
        <ul className="space-y-1 ml-5">
          {failedFiles.map((f) => (
            <li key={f.filename} className="text-[11px] text-red-700">
              <span className="font-medium">{f.filename}</span>
              {f.error && (
                <span className="text-red-500 block mt-0.5 leading-relaxed">{f.error}</span>
              )}
            </li>
          ))}
        </ul>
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
