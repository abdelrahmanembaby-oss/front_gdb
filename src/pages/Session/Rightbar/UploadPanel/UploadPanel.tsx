import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useUploadState } from "../../../../hooks/useUploadState";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import type { SessionFile } from "../../../../types/session.types";
import { type UploadPanelProps } from "../../../../types/upload.types";
import { SUPPORTED_FORMATS } from "../../../../utils/data";
import { handleFileRenaming } from "../../../../utils/uploadUtils";
import { FileInput } from "./FileInput";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";
import { UploadProgress } from "./UploadProgress";

const UploadPanel: React.FC<UploadPanelProps> = ({ onClose }) => {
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
    phase,
    uploadPct,
    busy,
    uploadDurationMs, // ✅ ADD THIS LINE
  } = useUploadState();
  

  const formatDuration = (ms: number | null) => {
    if (!ms) return "";
    if (ms < 1000) return `${ms.toFixed(0)} ms`;
    const sec = ms / 1000;
    return sec < 60
      ? `${sec.toFixed(1)} s`
      : `${(sec / 60).toFixed(1)} min`;
  };

  const [failedDetails, setFailedDetails] = useState<Record<string, string[]>>({});
  const [repNames, setRepNames] = useState<Record<string, string[]>>({});
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameMessagesState, setRenameMessagesState] = useState<string[]>([]);
  const [pendingRenamedFiles, setPendingRenamedFiles] = useState<File[] | null>(null);
  const [pendingCompletedKeys, setPendingCompletedKeys] = useState<string[] | null>(null);
  const storageKey = `upload_filenames_${sessionId}`;
  const { isAuthenticated } = useAuth();

  const { data: existingFiles = [] } = useQuery<SessionFile[]>({
    queryKey: ["allFiles", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", { params: { session_id: sessionId } });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const existingFilenames = existingFiles.map((f) => f.name);

  useEffect(() => {
    try {
      if ((!files || files.length === 0) && typeof window !== "undefined") {
        const raw = sessionStorage.getItem(storageKey);
        if (raw) {
          const names: string[] = JSON.parse(raw);
          if (names && names.length > 0) {
            const placeholders = names.map((n) => ({ name: n, __placeholder: true })) as unknown as File[];
            setFiles((prev) => (prev && prev.length > 0 ? prev : placeholders));
          }
        }
      }
    } catch { }
  }, [sessionId]);

  useEffect(() => {
    try {
      if (!files || files.length === 0) {
        sessionStorage.removeItem(storageKey);
      } else {
        const names = files.map((f) => (f && (f as any).name ? (f as any).name : ""));
        sessionStorage.setItem(storageKey, JSON.stringify(names));
      }
    } catch { }
  }, [files, storageKey]);

  const handlePanelClose = () => {
    try {
      if (!sessionId) {
        onClose();
        return;
      }
      const state = mgr.getState(sessionId);
      if (state && (state.phase === "failed" || state.phase === "canceled")) {
        mgr.clear(sessionId);
      }
    } catch { }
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
      sessionStorage.removeItem(storageKey);
    } catch { }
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
      sessionStorage.setItem(storageKey, JSON.stringify(nameList));
    } catch { }
  };

  const rawBasename = (name: string) => name.replace(/\.[^.]+$/, "");
  const extOf = (name: string) => name.slice(name.lastIndexOf(".")).toLowerCase();

  const buildGroupsByRawBasename = (fileList: File[], renameMap?: Record<string, string>) => {
    // Check if we have ZARR files (folder upload)
    const hasZarr = fileList.some(
      (f) =>
        ((f as any).webkitRelativePath as string | undefined)?.includes(".zarr/")
    );

    if (hasZarr) {
      // Group ZARR files by folder name (using renamed name if available)
      const groups: Record<string, { files: File[]; exts: Set<string>; displayNames: Set<string>; isZarr: boolean }> = {};
      fileList.forEach((f) => {
        const rel = (f as any).webkitRelativePath as string | undefined;
        if (rel) {
          const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
          if (match) {
            const originalFolderName = match[2] || "";
            // Use renamed folder name if rename mapping exists
            const folderName = renameMap?.[originalFolderName.toLowerCase()] || originalFolderName;
            const key = folderName.toLowerCase();
            if (!groups[key]) {
              groups[key] = { files: [], exts: new Set(), displayNames: new Set(), isZarr: true };
            }
            groups[key].files.push(f);
            groups[key].exts.add(".zarr"); // Mark as .zarr folder
            groups[key].displayNames.add(folderName);
          }
        }
      });
      return groups;
    }

    // For non-ZARR files, group by basename as before
    const groups: Record<string, { files: File[]; exts: Set<string>; displayNames: Set<string>; isZarr: boolean }> = {};
    fileList.forEach((f) => {
      const raw = rawBasename(f.name);
      const key = raw.toLowerCase();
      if (!groups[key]) groups[key] = { files: [], exts: new Set(), displayNames: new Set(), isZarr: false };
      groups[key].files.push(f);
      const ext = extOf(f.name);
      groups[key].exts.add(ext);
      // Store full filename with extension for display (we'll filter to primary later)
      groups[key].displayNames.add(f.name);
    });
    return groups;
  };

  const validateGroupsPerRaw = (groups: Record<string, { files: File[]; exts: Set<string>; displayNames: Set<string>; isZarr?: boolean }>) => {
    const required = (requiredFiles || []).map((r) => r.toLowerCase());
    const completed: string[] = [];
    const failed: string[] = [];
    const details: Record<string, string[]> = {};
    const displayMap: Record<string, string[]> = {};
    Object.keys(groups).forEach((key) => {
      const group = groups[key];
      const isZarrGroup = group.isZarr === true;

      // For display: show only the primary file for non-ZARR, or folder name for ZARR
      if (isZarrGroup) {
        displayMap[key] = Array.from(group.displayNames);
      } else {
        // Filter to show only files with the primary extension
        const allNames = Array.from(group.displayNames);
        const primaryFiles = allNames.filter((name) => {
          const ext = extOf(name);
          return ext === primaryExt.toLowerCase();
        });
        // If we found primary files, show those; otherwise show all (fallback)
        displayMap[key] = primaryFiles.length > 0 ? primaryFiles : allNames;
      }

      // For ZARR folders, skip extension validation - just check if we have files
      if (isZarrGroup) {
        if (group.files.length > 0) {
          completed.push(key);
        } else {
          failed.push(key);
          details[key] = ["No files found in ZARR folder"];
        }
      } else {
        // For regular files, validate extensions
        const provided = Array.from(group.exts);
        const missing = required.filter((ext) => !provided.includes(ext));
        if (missing.length === 0) {
          completed.push(key);
        } else {
          failed.push(key);
          details[key] = missing;
        }
      }
    });
    return { completed, failed, details, displayMap };
  };
  const queryClient = useQueryClient();

  const onFilesUploaded = () => {
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === sessionId;
        return sessionMatch && ["allFiles"].includes(rootKey);
      },
    });
    // Invalidate storage usage to refresh after upload
    queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
    try {
      sessionStorage.removeItem(storageKey);
    } catch { }
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setFailedDetails({});
    setRepNames({});
    setPendingRenamedFiles(null);
    setPendingCompletedKeys(null);
  }

  const performUpload = (filesToUpload: File[], completedKeys: string[]) => {
    if (!sessionId) {
      setIncompleteGroups(["❌ Missing session. Please reload the page."]);
      return;
    }
    if (!selectedFormat || filesToUpload.length === 0) {
      setIncompleteGroups(["⚠️ Please select files to upload."]);
      setMissingExts([]);
      return;
    }

    // For ZARR, skip extension validation since it's a folder format
    const isZarrFormat = selectedFormat === "ZARR";
    if (!isZarrFormat) {
      const providedExts = filesToUpload.map((f) => extOf(f.name));
      const missing = (requiredFiles || []).filter((ext) => !providedExts.includes(ext.toLowerCase()));
      setMissingExts(missing);
    } else {
      setMissingExts([]);
    }

    try {
      mgr.startUpload(sessionId, filesToUpload, primaryExt, selectedFormat, completedKeys, onFilesUploaded);
    } catch {
      setIncompleteGroups(["❌ Upload failed (client error)."]);
    }
  };

  const handleUpload = () => {
    const realFiles = (files || []).filter((f: any) => !f?.__placeholder);
    if (!realFiles.length) {
      setIncompleteGroups(["⚠️ Please select files to upload."]);
      setMissingExts([]);
      return;
    }

    const { renamedFiles, renameMessages, renameMap } = handleFileRenaming(realFiles, existingFilenames);
    const groups = buildGroupsByRawBasename(renamedFiles, renameMap);
    const { completed, failed, details, displayMap } = validateGroupsPerRaw(groups);

    setCompleteGroups(completed);
    setIncompleteGroups(failed);
    setFailedDetails(details);
    setRepNames(displayMap);

    // For ZARR format, skip global extension check since it's a folder
    const isZarrFormat = selectedFormat === "ZARR";
    if (!isZarrFormat) {
      const providedExtsLower = renamedFiles.map((f) => extOf(f.name));
      const globalMissing = (requiredFiles || []).filter((ext) => !providedExtsLower.includes(ext.toLowerCase()));
      setMissingExts(globalMissing);
    } else {
      setMissingExts([]);
    }

    const filesToUpload: File[] = [];

    // For ZARR, match files by folder name (using renamed name if renameMap exists)
    if (isZarrFormat) {
      renamedFiles.forEach((f) => {
        const rel = (f as any).webkitRelativePath as string | undefined;
        if (rel) {
          const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
          if (match) {
            const originalFolderName = match[2] || "";
            // Use renamed folder name if rename mapping exists
            const folderName = renameMap?.[originalFolderName.toLowerCase()] || originalFolderName;
            const key = folderName.toLowerCase();
            if (completed.includes(key)) filesToUpload.push(f);
          }
        }
      });
    } else {
      // For regular files, match by basename
      renamedFiles.forEach((f) => {
        const key = rawBasename(f.name).toLowerCase();
        if (completed.includes(key)) filesToUpload.push(f);
      });
    }

    if (filesToUpload.length === 0 && completed.length === 0) return;

    const proceedUpload = () => performUpload(filesToUpload, completed);

    if (renameMessages && renameMessages.length > 0) {
      setRenameMessagesState(renameMessages);
      setPendingRenamedFiles(filesToUpload);
      setPendingCompletedKeys(completed);
      setShowRenameModal(true);
      return;
    }

    proceedUpload();
  };

  const anyCompleted = completeGroups && completeGroups.length > 0;
  const anyFailed = incompleteGroups && incompleteGroups.length > 0;
  const uploadActuallyFinished =
    phase === "done"

  return (
    <div className="w-88 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center py-3 px-4 border-b border-gray-200">
        <h2 className="font-semibold">File Upload</h2>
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
                className={`flex-1 cursor-pointer px-4 py-2 rounded text-white ${busy || phase === "uploading" ? "bg-gray-400 cursor-not-allowed" : "bg-black hover:bg-gray-800"
                  }`}
              >
                {busy || phase === "uploading" ? "Uploading…" : "Upload"}
              </button>

              {phase === "uploading" && (
                <button
                  onClick={() => {
                    if (sessionId) UploadTaskManager.instance.cancelUpload(sessionId);
                  }}
                  className="flex-1 px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700"
                >
                  Cancel
                </button>
              )}
            </div>

            <UploadProgress uploadPct={uploadPct} phase={phase} />
          </>
        )}

        {uploadActuallyFinished && anyCompleted && (
          <div className="mt-4">
            <p className="text-sm text-green-700 font-semibold mb-1 flex items-center justify-between">
              <span>Upload complete:</span>
              {uploadDurationMs && (
                <span className="text-gray-600 font-normal ml-2">
                  ⏱ {formatDuration(uploadDurationMs)}
                </span>
              )}
            </p>
            <ul className="list-disc pl-5 text-sm text-gray-800">
              {completeGroups.map((key) => {
                const names = repNames[key] || [key];
                return (
                  <li key={key} className="text-green-700">
                    {names.join(", ")}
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

      <Modal size="md" isOpen={showRenameModal} onClose={() => setShowRenameModal(false)} scrollBehavior="inside">
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Duplicate Files Detected</h3>
          </ModalHeader>
          <ModalBody>
            <p className="text-sm text-gray-600 mb-2">The following files already exist and will be renamed:</p>
            <ul className="text-sm text-gray-800 list-disc pl-5">
              {renameMessagesState.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
            <p className="text-sm text-gray-600 mt-2">Do you want to continue with these renamed files?</p>
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button onPress={() => setShowRenameModal(false)}>Cancel</Button>
            <Button color="primary" onPress={() => {
              setShowRenameModal(false);
              const uploadFiles = pendingRenamedFiles ?? [];
              const completedKeys = pendingCompletedKeys ?? [];
              performUpload(uploadFiles, completedKeys);
            }}>Continue</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default UploadPanel;
