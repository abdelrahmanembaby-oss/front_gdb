import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useUploadState } from "../../../../hooks/useUploadState";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import type { SessionFile } from "../../../../types/session.types";
import { type UploadPanelProps } from "../../../../types/upload.types";
import { SUPPORTED_FORMATS } from "../../../../utils/data";
import {
  buildGroupsByRawBasename,
  formatMs,
  getMissingExts,
  handleFileRenaming,
  rawBasename,
  validateGroupsPerRaw,
} from "../../../../utils/uploadUtils";
import { FileInput } from "./FileInput";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";
import { UploadProgress } from "./UploadProgress";

const UploadPanel: React.FC<UploadPanelProps> = ({ onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const supportedFormatsQuery = useSupportedFormats();
  const supportedFormats = supportedFormatsQuery.data ?? SUPPORTED_FORMATS;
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
    completedGroupNames,
    setCompletedGroupNames,
    phase,
    uploadPct,
    processingPct,
    isResuming,
    busy,
    uploadDurationMs,
    fileProgresses,
  } = useUploadState(supportedFormats);

  const [failedDetails, setFailedDetails] = useState<Record<string, string[]>>({});
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameMessagesState, setRenameMessagesState] = useState<string[]>([]);
  const [pendingRenamedFiles, setPendingRenamedFiles] = useState<File[] | null>(null);
  const [pendingCompletedKeys, setPendingCompletedKeys] = useState<string[] | null>(null);
  const [pendingCompletedGroupNames, setPendingCompletedGroupNames] = useState<Record<string, string[]> | null>(null);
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
      if (
        state &&
        (state.phase === "failed" ||
          state.phase === "canceled" ||
          state.phase === "done")
      ) {
        mgr.clear(sessionId);
      }
    } catch { }
    onClose();
  };

  const resetUploadUiState = (shouldClearFiles: boolean) => {
    if (shouldClearFiles) {
      setFiles([]);
    }
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setFailedDetails({});
    setCompletedGroupNames({});
  };

  const handleFormatSelect = (format: string) => {
    setSelectedFormat(format);
    const cfg = supportedFormats[format];
    if (cfg) {
      setPrimaryExt(cfg.primaryExt);
      const required = cfg.alternatePrimaryExts?.length ? cfg.required : [cfg.primaryExt, ...cfg.required];
      setRequiredFiles(required);
    } else {
      setPrimaryExt("");
      setRequiredFiles([]);
    }
    resetUploadUiState(false);
    try {
      sessionStorage.removeItem(storageKey);
    } catch { }
  };

  const handleFileChange = (selectedFiles: File[]) => {
    setFiles(selectedFiles);
    resetUploadUiState(false);
    try {
      const nameList = selectedFiles.map((f) => (f as any).name || "");
      sessionStorage.setItem(storageKey, JSON.stringify(nameList));
    } catch { }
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
    resetUploadUiState(true);
    setPendingRenamedFiles(null);
    setPendingCompletedKeys(null);
    setPendingCompletedGroupNames(null);
  }

  const performUpload = (
    filesToUpload: File[],
    completedKeys: string[],
    groupNames: Record<string, string[]>
  ) => {
    if (!sessionId) {
      setIncompleteGroups(["❌ Missing session. Please reload the page."]);
      return;
    }
    if (!selectedFormat || filesToUpload.length === 0) {
      setIncompleteGroups(["⚠️ Please select files to upload."]);
      setMissingExts([]);
      return;
    }

    const cfg = supportedFormats[selectedFormat];
    const primaryExts = cfg ? [cfg.primaryExt, ...(cfg.alternatePrimaryExts || [])] : [];
    setMissingExts(getMissingExts(filesToUpload, requiredFiles, selectedFormat, primaryExts));

    try {
      mgr.startUpload(
        sessionId,
        filesToUpload,
        primaryExt,
        selectedFormat,
        completedKeys,
        groupNames,
        onFilesUploaded
      );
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
    const cfg = supportedFormats[selectedFormat];
    const primaryExts = cfg ? [cfg.primaryExt, ...(cfg.alternatePrimaryExts || [])] : [];
    const { completed, failed, details, displayMap } = validateGroupsPerRaw(
      groups,
      primaryExt,
      primaryExts,
      requiredFiles
    );

    setCompleteGroups(completed);
    setIncompleteGroups(failed);
    setFailedDetails(details);
    setCompletedGroupNames(displayMap);

    setMissingExts(getMissingExts(renamedFiles, requiredFiles, selectedFormat, primaryExts));

    const filesToUpload: File[] = [];
    const isZarrFormat = selectedFormat === "ZARR";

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

    const proceedUpload = () => performUpload(filesToUpload, completed, displayMap);

    if (renameMessages && renameMessages.length > 0) {
      setRenameMessagesState(renameMessages);
      setPendingRenamedFiles(filesToUpload);
      setPendingCompletedKeys(completed);
      setPendingCompletedGroupNames(displayMap);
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
    <div className="w-80 h-full bg-white border-l border-gray-200 shadow-sm flex flex-col transition-all duration-300 font-sans">
      <div className="flex justify-between items-center py-4 px-5 bg-white">
        <h2 className="font-semibold text-gray-800 text-base">File Upload</h2>
        <button
          onClick={handlePanelClose}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition"
        >
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {supportedFormatsQuery.isError && (
          <p className="text-xs text-yellow-700 mb-2">
            Using cached upload formats because the server list is unavailable.
          </p>
        )}
        <FormatSelector
          selectedFormat={selectedFormat}
          onFormatChange={handleFormatSelect}
          supportedFormats={supportedFormats}
        />

        {selectedFormat && (
          <>
            <FileInput
              selectedFormat={selectedFormat}
              supportedFormats={supportedFormats}
              onFileChange={handleFileChange}
            />
            <FileList files={files} missingExts={missingExts} />

            <div className="flex gap-2 mt-4">
              <Button
                onPress={handleUpload}
                isDisabled={busy || phase === "uploading"}
                className="flex-1 bg-black text-white"
              >
                {busy || phase === "uploading" ? "Uploading…" : "Upload"}
              </Button>

              {phase === "uploading" && (
                <Button
                  onPress={() => {
                    if (sessionId) UploadTaskManager.instance.cancelUpload(sessionId, files);
                  }}
                  color="danger"
                  className="flex-1"
                >
                  Cancel
                </Button>
              )}
            </div>

            {isResuming && phase === "uploading" && (
              <p className="text-xs text-blue-600 mt-2 animate-pulse">
                🔄 Resuming previous upload session...
              </p>
            )}

            <UploadProgress uploadPct={uploadPct} processingPct={processingPct} phase={phase} fileProgresses={fileProgresses} />
          </>
        )}

        {uploadActuallyFinished && anyCompleted && (
          <div className="mt-4">
            <p className="text-sm text-green-700 font-semibold mb-1 flex items-center justify-between">
              <span>Upload complete:</span>
              {uploadDurationMs && (
                <span className="text-gray-600 text-xs font-normal ml-2">
                  ⏱ {formatMs(uploadDurationMs)}
                </span>
              )}
            </p>
            <ul className="list-disc pl-5 text-sm text-gray-800">
              {completeGroups.map((key) => {
                const names = completedGroupNames[key] || [key];
                return (
                  <li key={key} className="text-green-700 break-all">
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
                const names = completedGroupNames[key] || [key];
                return (
                  <li key={key} className="text-red-700 break-all">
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
                <li key={idx} className="break-all">{msg}</li>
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
              const groupNames = pendingCompletedGroupNames ?? {};
              performUpload(uploadFiles, completedKeys, groupNames);
            }}>Continue</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default UploadPanel;
