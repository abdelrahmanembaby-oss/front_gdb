import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/utils/queryKeys";
import React, { useEffect, useState } from "react";
import { FiX, FiPaperclip, FiAlertCircle } from "react-icons/fi";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { useUploadGrouping } from "../../../../hooks/useUploadGrouping";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import type { SessionFile } from "../../../../types/session.types";
import { type UploadPanelProps } from "../../../../types/upload.types";
import { type RootState } from "../../../../redux/store";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import { CanceledPhase } from "./CanceledPhase";
import { FailedPhase } from "./FailedPhase";
import { IdlePhase } from "./IdlePhase";
import { PartialSuccessPhase } from "./PartialSuccessPhase";
import { ProgressPhase } from "./ProgressPhase";
import { SuccessPhase } from "./SuccessPhase";
import { ActionRequiredPhase } from "./ActionRequiredPhase";

const UploadPanel: React.FC<UploadPanelProps> = ({ onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const dispatch = useDispatch();

  const supportedFormatsQuery = useSupportedFormats();
  const supportedFormats = supportedFormatsQuery.data || {};

  const { data: existingFiles = [] } = useQuery<SessionFile[]>({
    queryKey: queryKeys.allFilesWithAction(sessionId!),
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId, include_action_required: true, include_processing: true },
      });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const { data: storageUsage } = useQuery({
    queryKey: queryKeys.storageUsage(),
    queryFn: async () => {
      const res = await api.get("/files/storage/usage");
      return res.data;
    },
    enabled: isAuthenticated,
  });

  const uploadState = useSelector((state: RootState) =>
    sessionId ? state.upload.sessions[sessionId] : null
  );

  const phase = uploadState?.localPhase || "idle";
  const errorCode = uploadState?.errorCode || null;
  const errorDetails = uploadState?.errorDetails || null;
  const errorMessage = uploadState?.errorMessage || errorDetails?.user_message || null;

  const [selectedFormat, setSelectedFormat] = useState<string>(uploadState?.selectedFormat ?? "");
  const [primaryExt, setPrimaryExt] = useState<string>(uploadState?.primaryExt ?? "");
  const [requiredFiles, setRequiredFiles] = useState<string[]>([]);

  useEffect(() => {
    if (selectedFormat && supportedFormats[selectedFormat]) {
      const cfg = supportedFormats[selectedFormat];
      const required = cfg.alternatePrimaryExts?.length
        ? cfg.required
        : [cfg.primaryExt, ...cfg.required];
      setRequiredFiles(required);
    }
  }, [selectedFormat, supportedFormats]);

  const {
    files,
    setFiles,
    incompleteGroups,
    failedDetails,
    completedGroupNames,
    missingExts,
    clearFiles,
    startUploadProcess,
    showRenameModal,
    setShowRenameModal,
    renameMessages,
    confirmRenameUpload,
  } = useUploadGrouping(sessionId, selectedFormat, supportedFormats, existingFiles, primaryExt, requiredFiles);

  const [uploadValidationError, setUploadValidationError] = useState<string | null>(null);
  const [completedAt, setCompletedAt] = useState<number | null>(null);

  const uploadPct = uploadState?.uploadPct || 0;
  const processingPct = uploadState?.processingPct || 0;
  const fileProgresses = uploadState?.fileProgresses || [];

  // Duration spans from startTime → when phase first reaches a terminal state.
  // uploadState.duration is stamped at bytes-done (uploading_complete), which is too early
  // for files that require server processing. We capture the wall-clock time here instead.
  const uploadDurationMs =
    completedAt && uploadState?.startTime
      ? completedAt - uploadState.startTime
      : uploadState?.duration || null;

  const isResuming = fileProgresses.some(f => f.isResumed && f.status !== "completed");
  const failedFileDetails = fileProgresses.filter(f => f.status === "failed");
  const uploadedCount = fileProgresses.filter(f => f.status === "completed").length;
  const skippedCount = fileProgresses.filter(f => f.status === "skipped").length;

  const usedBytes = storageUsage?.total_bytes || 0;
  const totalSelectedSize = files.reduce((sum, f) => sum + f.size, 0);
  const quotaLimit = (storageUsage?.max_storage_gb || 0) * 1024 * 1024 * 1024;
  const remainingBytes = storageUsage?.remaining_bytes ?? Math.max(quotaLimit - usedBytes, 0);
  const isPreflightQuotaExceeded = quotaLimit > 0 && totalSelectedSize > remainingBytes;

  const onFilesUploaded = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.allFiles(sessionId!) });
    queryClient.invalidateQueries({ queryKey: queryKeys.allFilesWithAction(sessionId!) });
    queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
  };

  useEffect(() => {
    if (phase === "done" || phase === "partial_success") {
      setCompletedAt(prev => prev ?? Date.now());
      onFilesUploaded();
    }
  }, [phase]);

  const handleDismiss = () => {
    UploadTaskManager.instance.clear(sessionId!);
    clearFiles();
    setSelectedFormat("");
    setPrimaryExt("");
    setCompletedAt(null);
  };

  const handlePanelClose = () => {
    if (sessionId && ["failed", "canceled", "done", "action_required", "partial_success"].includes(phase)) {
      UploadTaskManager.instance.clear(sessionId);
    }
    onClose();
  };

  const handleFormatSelect = (format: string) => {
    setUploadValidationError(null);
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

  const handleUpload = () => {
    setUploadValidationError(null);
    const result = startUploadProcess(onFilesUploaded, supportedFormats);
    if (result === "validation_failed") {
      setUploadValidationError("Selected file(s) don't match the required format. Check the file type and try again.");
    }
  };

  const getUploadButtonConfig = () => {
    const isActuallyUploading = sessionId ? UploadTaskManager.instance.isUploading(sessionId) : false;
    if (phase === "uploading" && isActuallyUploading) return { label: "Uploading...", disabled: true };
    if (phase === "processing") return { label: "Finishing Upload...", disabled: true };
    if (phase === "action_required") return { label: "Needs CRS", disabled: true };
    if (isPreflightQuotaExceeded && phase === "idle") return { label: "Quota Exceeded", disabled: true };
    if (files.length === 0 && phase === "idle") return { label: "Upload", disabled: true };
    return { label: "Upload", disabled: false };
  };
  const buttonConfig = getUploadButtonConfig();

  return (
    <div className="w-80 h-full bg-white shadow-sm flex flex-col font-sans">
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiPaperclip className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Upload Datasets</h2>
        </div>
        <button
          onClick={handlePanelClose}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
        >
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {phase === "done" && (
          <SuccessPhase
            uploadedCount={uploadedCount}
            skippedCount={skippedCount}
            uploadDurationMs={uploadDurationMs}
            onDismiss={handleDismiss}
          />
        )}

        {phase === "failed" && (
          <FailedPhase
            errorCode={errorCode}
            errorMessage={errorMessage}
            errorDetails={errorDetails}
            failedFileDetails={failedFileDetails}
            usedBytes={usedBytes}
            maxStorageGb={storageUsage?.max_storage_gb || 0}
            onDismiss={handleDismiss}
            onManageAssets={() => { onClose(); navigate("/profile"); }}
          />
        )}

        {phase === "action_required" && (
          <ActionRequiredPhase
            errorMessage={errorMessage}
            onDismiss={handleDismiss}
            onOpenCatalog={() => { handleDismiss(); dispatch(setActivePanel("files")); }}
          />
        )}

        {phase === "canceled" && (
          <CanceledPhase onDismiss={handleDismiss} />
        )}

        {phase === "partial_success" && (
          <PartialSuccessPhase
            fileProgresses={fileProgresses}
            failedFileDetails={failedFileDetails}
            onRetry={handleUpload}
            onDismiss={handleDismiss}
          />
        )}

        {phase === "idle" && (
          <IdlePhase
            selectedFormat={selectedFormat}
            supportedFormats={supportedFormats}
            files={files}
            missingExts={missingExts}
            incompleteGroups={incompleteGroups}
            failedDetails={failedDetails}
            completedGroupNames={completedGroupNames}
            isPreflightQuotaExceeded={isPreflightQuotaExceeded}
            totalSelectedSize={totalSelectedSize}
            remainingBytes={remainingBytes}
            uploadValidationError={uploadValidationError}
            buttonConfig={buttonConfig}
            onFormatChange={handleFormatSelect}
            onFilesChange={(f) => { setUploadValidationError(null); setFiles(f); }}
            onUpload={handleUpload}
          />
        )}

        {(phase === "preparing" || phase === "uploading" || phase === "processing") && (
          <ProgressPhase
            phase={phase}
            uploadPct={uploadPct}
            processingPct={processingPct}
            fileProgresses={fileProgresses}
            failedFiles={failedFileDetails}
            isResuming={isResuming}
            fileCount={files.length}
            buttonLabel={buttonConfig.label}
            onCancel={() => { if (sessionId) UploadTaskManager.instance.cancelUpload(sessionId, files); }}
          />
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
            <Button variant="light" onPress={() => setShowRenameModal(false)} className="text-gray-600">
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={() => confirmRenameUpload(onFilesUploaded, supportedFormats)}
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
