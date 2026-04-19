import React from "react";
import { Button } from "@heroui/react";
import { FiAlertCircle, FiHardDrive } from "react-icons/fi";
import type { FormatConfig } from "../../../../types/upload.types";
import { FileInput } from "./FileInput";
import { formatBytes } from "../../../../utils/uploadUtils";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";

interface IdlePhaseProps {
  selectedFormat: string;
  supportedFormats: Record<string, FormatConfig>;
  files: File[];
  missingExts: string[];
  incompleteGroups: string[];
  failedDetails: Record<string, string[]>;
  isPreflightQuotaExceeded: boolean;
  isFileSizeExceeded: boolean;
  maxFileSizeBytes: number;
  totalSelectedSize: number;
  remainingBytes: number;
  uploadValidationError: string | null;
  buttonConfig: { label: string; disabled: boolean };
  isAnalyzing: boolean; // 🚀 New prop
  onFormatChange: (format: string) => void;
  onFilesChange: (files: File[]) => void;
  onRemoveFile: (fileName: string) => void;
  onUpload: () => void;
}

export const IdlePhase: React.FC<IdlePhaseProps> = ({
  selectedFormat,
  supportedFormats,
  files,
  missingExts,
  incompleteGroups,
  failedDetails,
  isPreflightQuotaExceeded,
  isFileSizeExceeded,
  maxFileSizeBytes,
  totalSelectedSize,
  remainingBytes,
  uploadValidationError,
  buttonConfig,
  isAnalyzing,
  onFormatChange,
  onFilesChange,
  onRemoveFile,
  onUpload,
}) => {
  const hasFiles = files.length > 0;

  return (
    <>
      <FormatSelector
        selectedFormat={selectedFormat}
        onFormatChange={onFormatChange}
        supportedFormats={supportedFormats}
      />
      {selectedFormat && (
        <>
          <FileInput
            selectedFormat={selectedFormat}
            supportedFormats={supportedFormats}
            onFileChange={(f) => onFilesChange(f)}
          />
          <FileList files={files} missingExts={missingExts} onRemove={onRemoveFile} />

          {isPreflightQuotaExceeded && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg animate-in fade-in zoom-in duration-300">
              <div className="flex items-center gap-2 mb-1.5">
                <FiHardDrive className="text-amber-600" size={14} />
                <span className="text-xs font-bold text-amber-700 uppercase tracking-tight">Storage Limit Warning</span>
              </div>
              <p className="text-[11px] text-amber-600 leading-relaxed">
                This upload requires <strong>{formatBytes(totalSelectedSize)}</strong>, but you only have{" "}
                <strong>{formatBytes(remainingBytes)}</strong> available.
              </p>
            </div>
          )}

          {isFileSizeExceeded && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg animate-in fade-in zoom-in duration-300">
              <div className="flex items-center gap-2 mb-1.5">
                <FiAlertCircle className="text-red-600" size={14} />
                <span className="text-xs font-bold text-red-700 uppercase tracking-tight">File Size Limit Exceeded</span>
              </div>
              <p className="text-[11px] text-red-600 leading-relaxed">
                One or more files exceed the maximum upload size limit of{" "}
                <strong>{formatBytes(maxFileSizeBytes)}</strong>.
              </p>
            </div>
          )}

          {(hasFiles) && (
            <div className="flex gap-2 mt-4">
              <Button
                onPress={onUpload}
                isDisabled={buttonConfig.disabled || isAnalyzing}
                isLoading={isAnalyzing}
                className={`flex-1 ${buttonConfig.disabled || isAnalyzing ? "bg-gray-300" : "bg-gray-900 hover:bg-gray-800"} text-white font-medium transition-colors`}
              >
                {isAnalyzing ? "Analyzing..." : buttonConfig.label}
              </Button>
            </div>
          )}

          {uploadValidationError && (
            <div className="mt-3 flex items-start gap-1.5 p-2.5 bg-red-50 border border-red-200 rounded-lg">
              <FiAlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={13} />
              <p className="text-xs text-red-700">{uploadValidationError}</p>
            </div>
          )}

          {incompleteGroups.length > 0 && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-center gap-2 mb-1.5">
                <FiAlertCircle className="text-amber-600" size={16} />
                <span className="text-sm font-semibold text-amber-700">Incomplete Datasets</span>
              </div>
              <p className="text-[11px] text-amber-700 mb-2">
                Some datasets are missing files required for processing. Please add the missing extensions listed below to proceed with the upload.
              </p>
              <ul className="space-y-1.5 ml-5">
                {Object.entries(failedDetails).map(([key, missing]) => (
                  <li key={key} className="text-xs text-amber-700">
                    <span className="font-medium">{key}</span>
                    <span className="text-amber-600">
                      {missing.length > 0
                        ? ` — missing: ${missing.join(", ")}`
                        : " — missing required supporting files"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </>
  );
};
