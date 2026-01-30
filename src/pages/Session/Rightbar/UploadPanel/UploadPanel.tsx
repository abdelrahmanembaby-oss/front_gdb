import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { FiX, FiUploadCloud, FiAlertCircle, FiCheckCircle, FiXCircle } from "react-icons/fi";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { useUploadGrouping } from "../../../../hooks/useUploadGrouping";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import type { SessionFile } from "../../../../types/session.types";
import { type UploadPanelProps } from "../../../../types/upload.types";
import { SUPPORTED_FORMATS } from "../../../../utils/data";
import { formatMs } from "../../../../utils/uploadUtils";
import { FileInput } from "./FileInput";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";
import { UploadProgress } from "./UploadProgress";
import { RootState } from "../../../../redux/store";

const UploadPanel: React.FC<UploadPanelProps> = ({ onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  
  // 1. External Config & Data
  const supportedFormatsQuery = useSupportedFormats();
  const supportedFormats = supportedFormatsQuery.data ?? SUPPORTED_FORMATS;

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

  // 2. Format Selection State
  const [selectedFormat, setSelectedFormat] = useState<string>("");
  const [primaryExt, setPrimaryExt] = useState<string>("");
  const [requiredFiles, setRequiredFiles] = useState<string[]>([]);

  // 3. Grouping & Validation Hook
  const {
    files,
    setFiles,
    completeGroups,
    incompleteGroups,
    failedDetails,
    completedGroupNames,
    missingExts,
    clearFiles,
    startUploadProcess,
    showRenameModal,
    setShowRenameModal,
    renameMessages,
    confirmRenameUpload
  } = useUploadGrouping(
    sessionId,
    selectedFormat,
    supportedFormats,
    existingFilenames,
    primaryExt,
    requiredFiles
  );

  // 4. Global Upload State (Redux)
  const uploadState = useSelector((state: RootState) => 
    sessionId ? state.upload.sessions[sessionId] : null
  );
  
  const phase = uploadState?.phase || "idle";
  const uploadPct = uploadState?.uploadPct || 0;
  const processingPct = uploadState?.processingPct || 0;
  const isResuming = uploadState?.isResuming || false;
  const uploadDurationMs = uploadState?.totalMs || null;
  const fileProgresses = uploadState?.fileProgresses || [];
  const failedFiles = uploadState?.failedFiles || [];

  const onFilesUploaded = () => {
    queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
    queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
  };

  // 5. Lifecycle side-effects
  useEffect(() => {
    if (phase === "done") {
      onFilesUploaded();
      clearFiles();
    }
  }, [phase, clearFiles]);

  const handlePanelClose = () => {
    if (sessionId && ["failed", "canceled", "done"].includes(phase)) {
        UploadTaskManager.instance.clear(sessionId);
    }
    onClose();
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
    clearFiles();
  };

  const handleUpload = () => startUploadProcess(onFilesUploaded);

  const anyCompleted = completeGroups && completeGroups.length > 0;
  const hasFiles = files && files.length > 0 && files.some((f: any) => !f?.__placeholder);

  const getUploadButtonConfig = () => {
    if (phase === "uploading") return { label: "Uploading...", disabled: true };
    if (phase === "processing") return { label: "Processing...", disabled: true };
    if (!hasFiles) return { label: "Upload", disabled: true };
    return { label: "Upload", disabled: false };
  };
  const buttonConfig = getUploadButtonConfig();

  return (
    <div className="w-80 h-full bg-white border-l border-gray-200 shadow-sm flex flex-col transition-all duration-300 font-sans">
      {/* Header */}
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiUploadCloud className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Upload Files</h2>
        </div>
        <button
          onClick={handlePanelClose}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
          aria-label="Close upload panel"
        >
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {/* Server format warning */}
        {supportedFormatsQuery.isError && (
          <div className="flex items-start gap-2 p-2.5 mb-3 bg-amber-50 border border-amber-200 rounded-lg">
            <FiAlertCircle className="text-amber-600 flex-shrink-0 mt-0.5" size={14} />
            <p className="text-xs text-amber-700">
              Using cached formats. Server list unavailable.
            </p>
          </div>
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
              onFileChange={setFiles}
            />
            <FileList files={files} missingExts={missingExts} />

            {/* Action buttons */}
            <div className="flex gap-2 mt-4">
              <Button
                onPress={handleUpload}
                isDisabled={buttonConfig.disabled}
                className={`flex-1 ${buttonConfig.disabled ? "bg-gray-300" : "bg-gray-900 hover:bg-gray-800"} text-white font-medium transition-colors`}
              >
                {buttonConfig.label}
              </Button>

              {(phase === "uploading" || phase === "processing") && (
                <Button
                  onPress={() => {
                    if (sessionId) UploadTaskManager.instance.cancelUpload(sessionId, files);
                  }}
                  variant="bordered"
                  className="flex-1 border-red-300 text-red-600 hover:bg-red-50"
                >
                  Cancel
                </Button>
              )}
            </div>

            {/* Resume indicator */}
            {isResuming && phase === "uploading" && (
              <div className="flex items-center gap-2 mt-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
                <span className="text-blue-500 text-sm">↻</span>
                <p className="text-xs text-blue-700">
                  Resuming previous upload...
                </p>
              </div>
            )}

            <UploadProgress uploadPct={uploadPct} processingPct={processingPct} phase={phase} fileProgresses={fileProgresses} />
          </>
        )}

        {/* Success state */}
        {phase === "done" && anyCompleted && (
          <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <FiCheckCircle className="text-green-600" size={16} />
                <span className="text-sm font-semibold text-green-700">Upload complete</span>
              </div>
              {uploadDurationMs && (
                <span className="text-xs text-green-600 tabular-nums">
                  {formatMs(uploadDurationMs)}
                </span>
              )}
            </div>
            <ul className="space-y-1 ml-6">
              {completeGroups.map((key) => {
                const names = completedGroupNames[key] || [key];
                return (
                  <li key={key} className="text-sm text-green-700 break-all">
                    {names.join(", ")}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Failed state */}
        {phase === "failed" && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <FiXCircle className="text-red-600" size={16} />
              <span className="text-sm font-semibold text-red-700">Upload failed</span>
            </div>
            <p className="text-xs text-red-600 ml-6">
              Something went wrong. Please try again or check your connection.
            </p>
          </div>
        )}

        {/* Canceled state */}
        {phase === "canceled" && (
          <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded-lg">
            <div className="flex items-center gap-2">
              <FiXCircle className="text-gray-500" size={16} />
              <span className="text-sm font-medium text-gray-600">Upload canceled</span>
            </div>
          </div>
        )}

        {/* Partial success state - some files succeeded, some failed */}
        {phase === "partial_success" && (
          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <FiAlertCircle className="text-amber-600" size={16} />
              <span className="text-sm font-semibold text-amber-700">Partial upload</span>
            </div>
            <p className="text-xs text-amber-700 ml-6 mb-2">
              {fileProgresses.filter(f => f.status === "completed").length} file(s) uploaded successfully.
              {failedFiles.length} file(s) failed:
            </p>
            <ul className="space-y-1 ml-6 mb-3">
              {failedFiles.map((filename) => (
                <li key={filename} className="text-xs text-red-600 flex items-center gap-1">
                  <FiXCircle size={10} />
                  <span className="truncate">{filename}</span>
                </li>
              ))}
            </ul>
            <Button
              size="sm"
              onPress={handleUpload}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white font-medium"
            >
              Retry Failed Files
            </Button>
          </div>
        )}

        {/* Validation errors (missing files) */}
        {incompleteGroups.length > 0 && phase === "idle" && (
          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <FiAlertCircle className="text-amber-600" size={16} />
              <span className="text-sm font-semibold text-amber-700">Missing required files</span>
            </div>
            <ul className="space-y-1.5 ml-6">
              {Object.entries(failedDetails).map(([key, missing]) => {
                const names = completedGroupNames[key] || [key];
                return (
                  <li key={key} className="text-xs text-amber-700">
                    <span className="font-medium">{names.join(", ")}</span>
                    <span className="text-amber-600"> — needs: {missing.join(", ")}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <Modal size="md" isOpen={showRenameModal} onClose={() => setShowRenameModal(false)} scrollBehavior="inside">
        <ModalContent className="w-full">
          <ModalHeader className="pb-2">
            <div className="flex items-center gap-2">
              <FiAlertCircle className="text-amber-500" size={20} />
              <h3 className="text-base font-semibold text-gray-800">Files will be renamed</h3>
            </div>
          </ModalHeader>
          <ModalBody className="py-3">
            <p className="text-sm text-gray-600 mb-3">
              These files already exist in your session and will be uploaded with new names:
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto">
              <ul className="space-y-2">
                {renameMessages.map((msg, idx) => (
                  <li key={idx} className="text-sm text-gray-700 flex items-start gap-2">
                    <span className="text-gray-400 mt-0.5">→</span>
                    <span className="break-all">{msg}</span>
                  </li>
                ))}
              </ul>
            </div>
          </ModalBody>
          <ModalFooter className="pt-2 gap-2">
            <Button
              variant="light"
              onPress={() => setShowRenameModal(false)}
              className="text-gray-600"
            >
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={() => confirmRenameUpload(onFilesUploaded)}
              className="bg-gray-900 hover:bg-gray-800"
            >
              Upload with new names
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default UploadPanel;


  const anyCompleted = completeGroups && completeGroups.length > 0;
  const anyFailed = incompleteGroups && incompleteGroups.length > 0;
  const uploadActuallyFinished = phase === "done";
  const uploadFailed = phase === "failed";
  const uploadCanceled = phase === "canceled";
  const uploadPartialSuccess = phase === "partial_success";
  const hasFiles = files && files.length > 0 && files.some((f: any) => !f?.__placeholder);

  // Determine button state and label
  const getUploadButtonConfig = () => {
    if (phase === "uploading") return { label: "Uploading...", disabled: true };
    if (phase === "processing") return { label: "Processing...", disabled: true };
    if (!hasFiles) return { label: "Upload", disabled: true };
    return { label: "Upload", disabled: false };
  };
  const buttonConfig = getUploadButtonConfig();

  return (
    <div className="w-80 h-full bg-white border-l border-gray-200 shadow-sm flex flex-col transition-all duration-300 font-sans">
      {/* Header */}
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiUploadCloud className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Upload Files</h2>
        </div>
        <button
          onClick={handlePanelClose}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
          aria-label="Close upload panel"
        >
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {/* Server format warning */}
        {supportedFormatsQuery.isError && (
          <div className="flex items-start gap-2 p-2.5 mb-3 bg-amber-50 border border-amber-200 rounded-lg">
            <FiAlertCircle className="text-amber-600 flex-shrink-0 mt-0.5" size={14} />
            <p className="text-xs text-amber-700">
              Using cached formats. Server list unavailable.
            </p>
          </div>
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

            {/* Action buttons */}
            <div className="flex gap-2 mt-4">
              <Button
                onPress={handleUpload}
                isDisabled={buttonConfig.disabled}
                className={`flex-1 ${buttonConfig.disabled ? "bg-gray-300" : "bg-gray-900 hover:bg-gray-800"} text-white font-medium transition-colors`}
              >
                {buttonConfig.label}
              </Button>

              {(phase === "uploading" || phase === "processing") && (
                <Button
                  onPress={() => {
                    if (sessionId) UploadTaskManager.instance.cancelUpload(sessionId, files);
                  }}
                  variant="bordered"
                  className="flex-1 border-red-300 text-red-600 hover:bg-red-50"
                >
                  Cancel
                </Button>
              )}
            </div>

            {/* Resume indicator */}
            {isResuming && phase === "uploading" && (
              <div className="flex items-center gap-2 mt-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
                <span className="text-blue-500 text-sm">↻</span>
                <p className="text-xs text-blue-700">
                  Resuming previous upload...
                </p>
              </div>
            )}

            <UploadProgress uploadPct={uploadPct} processingPct={processingPct} phase={phase} fileProgresses={fileProgresses} />
          </>
        )}

        {/* Success state */}
        {uploadActuallyFinished && anyCompleted && (
          <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <FiCheckCircle className="text-green-600" size={16} />
                <span className="text-sm font-semibold text-green-700">Upload complete</span>
              </div>
              {uploadDurationMs && (
                <span className="text-xs text-green-600 tabular-nums">
                  {formatMs(uploadDurationMs)}
                </span>
              )}
            </div>
            <ul className="space-y-1 ml-6">
              {completeGroups.map((key) => {
                const names = completedGroupNames[key] || [key];
                return (
                  <li key={key} className="text-sm text-green-700 break-all">
                    {names.join(", ")}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Failed state */}
        {uploadFailed && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <FiXCircle className="text-red-600" size={16} />
              <span className="text-sm font-semibold text-red-700">Upload failed</span>
            </div>
            <p className="text-xs text-red-600 ml-6">
              Something went wrong. Please try again or check your connection.
            </p>
          </div>
        )}

        {/* Canceled state */}
        {uploadCanceled && (
          <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded-lg">
            <div className="flex items-center gap-2">
              <FiXCircle className="text-gray-500" size={16} />
              <span className="text-sm font-medium text-gray-600">Upload canceled</span>
            </div>
          </div>
        )}

        {/* Partial success state - some files succeeded, some failed */}
        {uploadPartialSuccess && (
          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <FiAlertCircle className="text-amber-600" size={16} />
              <span className="text-sm font-semibold text-amber-700">Partial upload</span>
            </div>
            <p className="text-xs text-amber-700 ml-6 mb-2">
              {fileProgresses.filter(f => f.status === "completed").length} file(s) uploaded successfully.
              {failedFiles.length} file(s) failed:
            </p>
            <ul className="space-y-1 ml-6 mb-3">
              {failedFiles.map((filename) => (
                <li key={filename} className="text-xs text-red-600 flex items-center gap-1">
                  <FiXCircle size={10} />
                  <span className="truncate">{filename}</span>
                </li>
              ))}
            </ul>
            <Button
              size="sm"
              onPress={handleUpload}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white font-medium"
            >
              Retry Failed Files
            </Button>
          </div>
        )}

        {/* Validation errors (missing files) */}
        {anyFailed && !uploadFailed && !uploadCanceled && phase === "idle" && (
          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <FiAlertCircle className="text-amber-600" size={16} />
              <span className="text-sm font-semibold text-amber-700">Missing required files</span>
            </div>
            <ul className="space-y-1.5 ml-6">
              {Object.entries(failedDetails).map(([key, missing]) => {
                const names = completedGroupNames[key] || [key];
                return (
                  <li key={key} className="text-xs text-amber-700">
                    <span className="font-medium">{names.join(", ")}</span>
                    <span className="text-amber-600"> — needs: {missing.join(", ")}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <Modal size="md" isOpen={showRenameModal} onClose={() => setShowRenameModal(false)} scrollBehavior="inside">
        <ModalContent className="w-full">
          <ModalHeader className="pb-2">
            <div className="flex items-center gap-2">
              <FiAlertCircle className="text-amber-500" size={20} />
              <h3 className="text-base font-semibold text-gray-800">Files will be renamed</h3>
            </div>
          </ModalHeader>
          <ModalBody className="py-3">
            <p className="text-sm text-gray-600 mb-3">
              These files already exist in your session and will be uploaded with new names:
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto">
              <ul className="space-y-2">
                {renameMessagesState.map((msg, idx) => (
                  <li key={idx} className="text-sm text-gray-700 flex items-start gap-2">
                    <span className="text-gray-400 mt-0.5">→</span>
                    <span className="break-all">{msg}</span>
                  </li>
                ))}
              </ul>
            </div>
          </ModalBody>
          <ModalFooter className="pt-2 gap-2">
            <Button
              variant="light"
              onPress={() => setShowRenameModal(false)}
              className="text-gray-600"
            >
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={() => {
                setShowRenameModal(false);
                const uploadFiles = pendingRenamedFiles ?? [];
                const completedKeys = pendingCompletedKeys ?? [];
                const groupNames = pendingCompletedGroupNames ?? {};
                performUpload(uploadFiles, completedKeys, groupNames);
              }}
              className="bg-gray-900 hover:bg-gray-800"
            >
              Upload with new names
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default UploadPanel;
