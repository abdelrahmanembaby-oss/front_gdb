import React from "react";
import { FiX } from "react-icons/fi";
import { useParams } from "react-router-dom";
import { useUploadState } from "../../../../hooks/useUploadState";
import { type UploadModalProps } from "../../../../types/upload.types";
import { SUPPORTED_FORMATS } from "../../../../utils/data";
import {
  handleFileRenaming,
  validateFileGroups,
} from "../../../../utils/uploadUtils";
import { FileInput } from "./FileInput";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";
import { UploadProgress } from "./UploadProgress";
import { UploadResults } from "./UploadResults";

const UploadModal: React.FC<UploadModalProps> = ({
  onFilesUploaded,
  onClose,
  existingFilenames,
  onDuplicateDetected,
  setIsUploading,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();

  const {
    mgr,
    selectedFormat,
    setSelectedFormat,
    primaryExt,
    setPrimaryExt,
    requiredFiles,
    setRequiredFiles,
    files,
    setFiles,
    completeGroups,
    setCompleteGroups,
    incompleteGroups,
    setIncompleteGroups,
    missingExts,
    setMissingExts,
    uploadDurationMs,
    phase,
    uploadPct,
    busy,
    resetLocalState,
  } = useUploadState(sessionId, setIsUploading);

  const handlePanelClose = () => {
    const state = mgr.getState(sessionId);
    if (state.phase === "done" || state.phase === "failed") {
      mgr.clear(sessionId);
      resetLocalState();
    }
    onClose();
  };

  const handleFormatSelect = (format: string) => {
    setSelectedFormat(format);
    const cfg = SUPPORTED_FORMATS[format];
    if (cfg) {
      setPrimaryExt(cfg.primaryExt);
      setRequiredFiles([cfg.primaryExt, ...cfg.required]);
    }
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
  };

  const handleFileChange = (selectedFiles: File[]) => {
    setFiles(selectedFiles);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
  };

  const validateAndStart = (filesToUpload: File[]) => {
    if (!selectedFormat || filesToUpload.length === 0) {
      setIncompleteGroups(["⚠️ Please select files to upload."]);
      setMissingExts([]);
      return;
    }

    const { completed, failed } = validateFileGroups(filesToUpload, requiredFiles);

    if (completed.length === 0) {
      setCompleteGroups([]);
      setIncompleteGroups(failed);

      // Compute missing extensions
      const providedExts = filesToUpload.map(f =>
        f.name.slice(f.name.lastIndexOf(".")).toLowerCase()
      );
      const missing = requiredFiles.filter(
        ext => !providedExts.includes(ext.toLowerCase())
      );
      setMissingExts(missing);
      return;
    }

    setCompleteGroups(completed);
    setIncompleteGroups(failed);

    const providedExts = filesToUpload.map(f =>
      f.name.slice(f.name.lastIndexOf(".")).toLowerCase()
    );
    const missing = requiredFiles.filter(
      ext => !providedExts.includes(ext.toLowerCase())
    );
    setMissingExts(missing);

    const validFiles = filesToUpload.filter((file) => {
      const baseName = file.name.replace(/\.[^.]+$/, "").toLowerCase();
      return completed.includes(baseName);
    });

    mgr.startUpload(
      sessionId,
      validFiles,
      primaryExt,
      selectedFormat,
      completed,
      onFilesUploaded
    );
  };


  const handleUpload = () => {
    const { renamedFiles, renameMessages } = handleFileRenaming(
      files,
      existingFilenames
    );

    if (renameMessages.length > 0) {
      const message =
        `⚠️ The following files already exist:\n` +
        `${renameMessages.join("\n")}\n\n` +
        `They will be saved with these new names. Do you want to continue?`;
      const proceed = () => validateAndStart(renamedFiles);
      onDuplicateDetected(message, proceed);
    } else {
      validateAndStart(renamedFiles);
    }
  };

  return (
    <div className="w-88 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold">File Upload</h2>

        <button
          onClick={handlePanelClose}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
          title="Collapse"
        >
          <FiX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <FormatSelector
          selectedFormat={selectedFormat}
          onFormatChange={handleFormatSelect}
          supportedFormats={SUPPORTED_FORMATS}
        />

        {selectedFormat && (
          <>
            <FileInput
              selectedFormat={selectedFormat}
              supportedFormats={SUPPORTED_FORMATS}
              onFileChange={handleFileChange}
            />

            <FileList files={files} missingExts={missingExts} />

            <button
              onClick={handleUpload}
              disabled={busy}
              className={`cursor-pointer mt-4 w-full px-4 py-2 rounded text-white ${busy
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-black hover:bg-gray-800"
                }`}
            >
              {busy ? "Uploading…" : "Upload"}
            </button>

            <UploadProgress uploadPct={uploadPct} phase={phase} />
          </>
        )}

        <UploadResults
          phase={phase}
          completeGroups={completeGroups}
          incompleteGroups={incompleteGroups}
          uploadDurationMs={uploadDurationMs}
        />
      </div>
    </div>
  );
};

export default UploadModal;
