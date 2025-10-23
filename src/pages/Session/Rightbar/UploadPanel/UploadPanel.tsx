import React, { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";
import { useParams } from "react-router-dom";
import Popup from "../../../../components/Popup";
import { useUploadState } from "../../../../hooks/useUploadState";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import { type UploadPanelProps } from "../../../../types/upload.types";
import { SUPPORTED_FORMATS } from "../../../../utils/data";
import { handleFileRenaming } from "../../../../utils/uploadUtils";
import { FileInput } from "./FileInput";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";
import { UploadProgress } from "./UploadProgress";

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

  const [failedDetails, setFailedDetails] = useState<Record<string, string[]>>({});
  const [repNames, setRepNames] = useState<Record<string, string[]>>({});
  const storageKey = `upload_filenames_${sessionId}`;

  useEffect(() => {
    try {
      if ((!files || files.length === 0) && typeof window !== "undefined") {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const names: string[] = JSON.parse(raw);
          if (names && names.length > 0) {
            const placeholders = names.map((n) => ({ name: n, __placeholder: true })) as unknown as File[];
            setFiles((prev) => (prev && prev.length > 0 ? prev : placeholders));
          }
        }
      }
    } catch {
    }
  }, [sessionId]);

  useEffect(() => {
    try {
      if (!files || files.length === 0) {
        localStorage.removeItem(storageKey);
      } else {
        const names = files.map((f) => (f && (f as any).name ? (f as any).name : ""));
        localStorage.setItem(storageKey, JSON.stringify(names));
      }
    } catch {}
  }, [files, storageKey]);

  const handlePanelClose = () => {
    try {
      const state = mgr.getState(sessionId);
      if (state && (state.phase === "failed" || state.phase === "canceled")) {
        mgr.clear(sessionId);
      }
    } catch {}
    onClose();
  };

  const handleFormatSelect = (format: string) => {
    setSelectedFormat(format);
    const cfg = SUPPORTED_FORMATS[format];
    if (cfg) {
      setPrimaryExt(cfg.primaryExt);
      setRequiredFiles([cfg.primaryExt, ...cfg.required]);
    } else {
      setPrimaryExt("");
      setRequiredFiles([]);
    }
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setFailedDetails({});
    setRepNames({});
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  };

  const handleFileChange = (selectedFiles: File[]) => {
    setFiles(selectedFiles);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setFailedDetails({});
    setRepNames({});
    try {
      const nameList = selectedFiles.map((f) => (f as any).name || "");
      localStorage.setItem(storageKey, JSON.stringify(nameList));
    } catch {}
  };

  const rawBasename = (name: string) => name.replace(/\.[^.]+$/, "");
  const extOf = (name: string) => name.slice(name.lastIndexOf(".")).toLowerCase();

  const buildGroupsByRawBasename = (fileList: File[]) => {
    const groups: Record<
      string,
      { files: File[]; exts: Set<string>; displayNames: Set<string> }
    > = {};
    fileList.forEach((f) => {
      const raw = rawBasename(f.name);
      const key = raw.toLowerCase();
      if (!groups[key]) groups[key] = { files: [], exts: new Set(), displayNames: new Set() };
      groups[key].files.push(f);
      groups[key].exts.add(extOf(f.name));
      groups[key].displayNames.add(raw);
    });
    return groups;
  };

  const validateGroupsPerRaw = (groups: Record<string, { files: File[]; exts: Set<string>; displayNames: Set<string> }>) => {
    const required = (requiredFiles || []).map((r) => r.toLowerCase());
    const completed: string[] = [];
    const failed: string[] = [];
    const details: Record<string, string[]> = {};
    const displayMap: Record<string, string[]> = {};
    Object.keys(groups).forEach((key) => {
      const provided = Array.from(groups[key].exts);
      const missing = required.filter((ext) => !provided.includes(ext));
      displayMap[key] = Array.from(groups[key].displayNames);
      if (missing.length === 0) {
        completed.push(key);
      } else {
        failed.push(key);
        details[key] = missing;
      }
    });
    return { completed, failed, details, displayMap };
  };

  const performUpload = (filesToUpload: File[], completedKeys: string[]) => {
    if (!selectedFormat || filesToUpload.length === 0) {
      setIncompleteGroups(["⚠️ Please select files to upload."]);
      setMissingExts([]);
      return;
    }
    const providedExts = filesToUpload.map((f) => extOf(f.name));
    const missing = (requiredFiles || []).filter((ext) => !providedExts.includes(ext.toLowerCase()));
    setMissingExts(missing);
    try {
      mgr.startUpload(sessionId, filesToUpload, primaryExt, selectedFormat, completedKeys, onFilesUploaded);
    } catch {
      setIncompleteGroups(["❌ Upload failed (client error)."]);
    }
  };

  const handleUpload = () => {
    const { renamedFiles, renameMessages } = handleFileRenaming(files, existingFilenames);
    const groups = buildGroupsByRawBasename(renamedFiles);
    const { completed, failed, details, displayMap } = validateGroupsPerRaw(groups);

    setCompleteGroups(completed);
    setIncompleteGroups(failed);
    setFailedDetails(details);
    setRepNames(displayMap);

    const providedExtsLower = renamedFiles.map((f) => extOf(f.name));
    const globalMissing = (requiredFiles || []).filter((ext) => !providedExtsLower.includes(ext.toLowerCase()));
    setMissingExts(globalMissing);

    const filesToUpload: File[] = [];
    renamedFiles.forEach((f) => {
      const key = rawBasename(f.name).toLowerCase();
      if (completed.includes(key)) filesToUpload.push(f);
    });

    if (filesToUpload.length === 0 && completed.length === 0) {
      return;
    }

    const proceedUpload = () => performUpload(filesToUpload, completed);

    if (renameMessages && renameMessages.length > 0) {
      const message =
        `⚠️ The following files already exist:\n` +
        `${renameMessages.join("\n")}\n\n` +
        `They will be saved with these new names. Do you want to continue?`;
      if (typeof onDuplicateDetected === "function") {
        onDuplicateDetected(message, proceedUpload);
      } else {
        proceedUpload();
      }
      return;
    }

    proceedUpload();
  };

  const anyCompleted = completeGroups && completeGroups.length > 0;
  const anyFailed = incompleteGroups && incompleteGroups.length > 0;

  const uploadActuallyFinished =
    phase === "completed" ||
    phase === "succeeded" ||
    phase === "done" ||
    (typeof uploadPct === "number" && uploadPct >= 100);

  return (
    <div className="w-88 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold">File Upload</h2>
        <button onClick={handlePanelClose} className="cursor-pointer text-gray-500 text-xl hover:text-gray-700" title="Collapse">
          <FiX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <FormatSelector selectedFormat={selectedFormat} onFormatChange={handleFormatSelect} supportedFormats={SUPPORTED_FORMATS} />

        {selectedFormat && (
          <>
            <FileInput selectedFormat={selectedFormat} supportedFormats={SUPPORTED_FORMATS} onFileChange={handleFileChange} />

            <FileList files={files} missingExts={missingExts} />

            <div className="flex gap-2 mt-4">
              <button
                onClick={handleUpload}
                disabled={busy || phase === "uploading"}
                className={`flex-1 cursor-pointer px-4 py-2 rounded text-white ${busy || phase === "uploading" ? "bg-gray-400 cursor-not-allowed" : "bg-black hover:bg-gray-800"}`}
              >
                {busy || phase === "uploading" ? "Uploading…" : "Upload"}
              </button>

              {phase === "uploading" && (
                <button onClick={() => UploadTaskManager.instance.cancelUpload(sessionId)} className="flex-1 px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700">
                  Cancel
                </button>
              )}
            </div>

            <UploadProgress uploadPct={uploadPct} phase={phase} />
          </>
        )}

        {uploadActuallyFinished && anyCompleted && (
          <div className="mt-4">
            <p className="text-sm text-green-700 font-semibold mb-1">Upload complete:</p>
            <ul className="list-disc pl-5 text-sm text-gray-800">
              {completeGroups.map((key) => {
                const names = repNames[key] || [key];
                const display = names.join(", ");
                return (
                  <li key={key} className="text-green-700">
                    {display}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {anyFailed && (
          <div className="mt-4">
            <p className="text-sm text-red-700 font-semibold mb-1">Upload incomplete:</p>
            <ul className="list-disc pl-5 text-sm text-gray-800">
              {Object.entries(failedDetails).map(([key, missing]) => {
                const names = repNames[key] || [key];
                return (
                  <li key={key} className="text-red-700">
                    {names.join(", ")} — missing: {missing.join(", ")}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {duplicatePopup && (
        <Popup message={duplicatePopup} onConfirm={handleContinueUpload} onCancel={() => setDuplicatePopup(null)} />
      )}
    </div>
  );
};

export default UploadPanel;
