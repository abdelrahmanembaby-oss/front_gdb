import React, { useState } from "react";
import { FiX } from "react-icons/fi";
import { useParams } from "react-router-dom";
import Popup from "../../../../components/Popup";
import { useUploadState } from "../../../../hooks/useUploadState";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import { type UploadPanelProps } from "../../../../types/upload.types";
import { SUPPORTED_FORMATS } from "../../../../utils/data";
import { handleFileRenaming, validateFileGroups } from "../../../../utils/uploadUtils";
import { FileInput } from "./FileInput";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";
import { UploadProgress } from "./UploadProgress";
import { UploadResults } from "./UploadResults";

const UploadPanel: React.FC<UploadPanelProps> = ({
  onFilesUploaded,
  onClose,
  existingFilenames,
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
  } = useUploadState();

  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);
  const [onContinueDuplicate, setOnContinueDuplicate] = useState<(() => void) | null>(null);

  const handleContinueUpload = () => {
    if (onContinueDuplicate) onContinueDuplicate();
    setDuplicatePopup(null);
    setOnContinueDuplicate(null);
  };

  const handlePanelClose = () => {
    const state = mgr.getState(sessionId);
    if (state.phase === "done" || state.phase === "failed" || state.phase === "canceled") {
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
      const providedExts = filesToUpload.map((f) => f.name.slice(f.name.lastIndexOf(".")).toLowerCase());
      const missing = requiredFiles.filter((ext) => !providedExts.includes(ext.toLowerCase()));
      setMissingExts(missing);
      return;
    }

    setCompleteGroups(completed);
    setIncompleteGroups(failed);
    const providedExts = filesToUpload.map((f) => f.name.slice(f.name.lastIndexOf(".")).toLowerCase());
    const missing = requiredFiles.filter((ext) => !providedExts.includes(ext.toLowerCase()));
    setMissingExts(missing);

    const validFiles = filesToUpload.filter((file) => {
      const baseName = file.name.replace(/\.[^.]+$/, "").toLowerCase();
      return completed.includes(baseName);
    });

    mgr.startUpload(sessionId, validFiles, primaryExt, selectedFormat, completed, onFilesUploaded);
  };

  const handleUpload = () => {
    const { renamedFiles, renameMessages } = handleFileRenaming(files, existingFilenames);

    if (renameMessages.length > 0) {
      const message =
        `⚠️ The following files already exist:\n` +
        `${renameMessages.join("\n")}\n\n` +
        `They will be saved with these new names. Do you want to continue?`;
      const proceed = () => validateAndStart(renamedFiles);
      setDuplicatePopup(message);
      setOnContinueDuplicate(() => proceed);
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

            <div className="flex gap-2 mt-4">
              <button
                onClick={handleUpload}
                disabled={busy || phase === "uploading"}
                className={`flex-1 cursor-pointer px-4 py-2 rounded text-white ${busy || phase === "uploading"
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-black hover:bg-gray-800"
                  }`}
              >
                {busy || phase === "uploading" ? "Uploading…" : "Upload"}
              </button>

              {phase === "uploading" && (
                <button
                  onClick={() => UploadTaskManager.instance.cancelUpload(sessionId)}
                  className="flex-1 px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700"
                >
                  Cancel
                </button>
              )}
            </div>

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

      {duplicatePopup && (
        <Popup message={duplicatePopup} onConfirm={handleContinueUpload} onCancel={() => setDuplicatePopup(null)} />
      )}
    </div>
  );
};

export default UploadPanel;
