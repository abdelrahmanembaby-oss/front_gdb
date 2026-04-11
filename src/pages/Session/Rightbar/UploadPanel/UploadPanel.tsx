import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/utils/queryKeys";
import React, { useEffect, useRef, useState } from "react";
import { FiX, FiUploadCloud, FiAlertCircle } from "react-icons/fi";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { usePublicConfig } from "../../../../hooks/usePublicConfig";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { useUploadGrouping } from "../../../../hooks/useUploadGrouping";
import { cancelUpload, clearUploadSession, isSessionUploading, rehydrateUploadSession } from "../../../../redux/slices/uploadThunks";
import type { SessionFile } from "../../../../types/session.types";
import { type UploadPanelProps } from "../../../../types/upload.types";
import { type RootState } from "../../../../redux/store";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import { TerminalPhase } from "./TerminalPhase";
import { IdlePhase } from "./IdlePhase";
import { UploadProgress } from "./UploadProgress";

const UploadPanel: React.FC<UploadPanelProps> = ({ onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const dispatch = useDispatch();
  const latestSessionIdRef = useRef<string | undefined>(sessionId);
  const latestPhaseRef = useRef<string>("idle");

  const supportedFormatsQuery = useSupportedFormats();
  const { data: publicConfig } = usePublicConfig();
  const supportedFormats =
    publicConfig?.supported_formats ||
    supportedFormatsQuery.data ||
    {};

  const { data: existingFiles = [] } = useQuery<SessionFile[]>({
    queryKey: queryKeys.catalogFiles(sessionId!),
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
    latestSessionIdRef.current = sessionId;
    latestPhaseRef.current = phase;
  }, [sessionId, phase]);

  useEffect(() => {
    return () => {
      const latestSessionId = latestSessionIdRef.current;
      const latestPhase = latestPhaseRef.current;
      if (
        latestSessionId &&
        ["failed", "canceled", "done", "action_required", "partial_success"].includes(latestPhase)
      ) {
        dispatch(clearUploadSession(latestSessionId) as any);
      }
    };
  }, [dispatch]);

  useEffect(() => {
    if (sessionId && isAuthenticated) {
      dispatch(rehydrateUploadSession(sessionId) as any);
    }
  }, [sessionId, isAuthenticated, dispatch]);

  useEffect(() => {
    if (uploadState?.selectedFormat && !selectedFormat) {
      setSelectedFormat(uploadState.selectedFormat);
    }
  }, [uploadState?.selectedFormat, selectedFormat]);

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
    missingExts,
    clearFiles,
    removeFile,
    startUploadProcess,
    showRenameModal,
    setShowRenameModal,
    renameMessages,
    confirmRenameUpload,
    isAnalyzing,
  } = useUploadGrouping(sessionId, selectedFormat, supportedFormats, existingFiles, primaryExt, requiredFiles);

  const [uploadValidationError, setUploadValidationError] = useState<string | null>(null);

  const uploadPct = uploadState?.uploadPct || 0;
  const processingPct = uploadState?.processingPct || 0;
  const fileProgresses = uploadState?.fileProgresses || [];

  const uploadDurationMs = uploadState?.duration || null;

  const isResuming = fileProgresses.some(f => f.isResumed && f.status !== "completed");
  const uploadedCount = fileProgresses.filter(f => f.status === "completed").length;
  const skippedCount = fileProgresses.filter(f => f.status === "skipped").length;

  const usedBytes = storageUsage?.total_bytes || 0;
  const totalSelectedSize = files.reduce((sum, f) => sum + f.size, 0);
  const quotaLimit = (storageUsage?.max_storage_gb || 0) * 1024 * 1024 * 1024;
  const remainingBytes = storageUsage?.remaining_bytes ?? Math.max(quotaLimit - usedBytes, 0);
  const isPreflightQuotaExceeded = quotaLimit > 0 && totalSelectedSize > remainingBytes;

  // Check individual file size limits
  const maxFileSizeBytes = (publicConfig?.max_file_upload_size || 5) * 1024 * 1024 * 1024;
  const oversizedFiles = files.filter(f => f.size > maxFileSizeBytes);
  const isFileSizeExceeded = oversizedFiles.length > 0;

  const onFilesUploaded = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.allFiles(sessionId!) });
    queryClient.invalidateQueries({ queryKey: queryKeys.catalogFiles(sessionId!) });
    queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
  };

  useEffect(() => {
    if (["done", "partial_success", "action_required"].includes(phase)) {
      onFilesUploaded();
    }
  }, [phase]);

  const handleDismiss = () => {
    if (sessionId) dispatch(clearUploadSession(sessionId) as any);
    // Note: We deliberately DON'T call clearFiles() here.
    // This allows the user to go back to the list and adjust/retry without re-selecting.
    setSelectedFormat("");
    setPrimaryExt("");
  };

  const handlePanelClose = () => {
    if (sessionId && ["failed", "canceled", "done", "action_required", "partial_success"].includes(phase)) {
      dispatch(clearUploadSession(sessionId) as any);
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
      setUploadValidationError("Some file sets are incomplete. Add the missing files and try again.");
    }
  };

  const getUploadButtonConfig = () => {
    const isActuallyUploading = sessionId ? isSessionUploading(sessionId) : false;
    const hasMissingFiles = incompleteGroups.length > 0 || missingExts.length > 0;
    if (phase === "uploading" && isActuallyUploading) return { label: "Uploading...", disabled: true };
    if (phase === "processing") return { label: "Finishing Upload...", disabled: true };
    if (phase === "action_required") return { label: "Needs CRS", disabled: true };
    if (isAnalyzing) return { label: "Analyzing...", disabled: true };
    if (hasMissingFiles && phase === "idle") return { label: "Add missing files", disabled: true };
    if (isFileSizeExceeded && phase === "idle") return { label: "File Too Large", disabled: true };
    if (isPreflightQuotaExceeded && phase === "idle") return { label: "Quota Exceeded", disabled: true };
    if (files.length === 0 && phase === "idle") return { label: "Upload", disabled: true };
    return { label: "Upload", disabled: false };
  };
  const buttonConfig = getUploadButtonConfig();

  return (
    <div className="w-80 h-full bg-white shadow-sm flex flex-col font-sans">
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiUploadCloud className="text-gray-600" size={18} />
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
        {["done", "failed", "partial_success", "canceled", "action_required"].includes(phase) && (
          <TerminalPhase
            phase={phase as any}
            uploadedCount={uploadedCount}
            skippedCount={skippedCount}
            uploadDurationMs={uploadDurationMs}
            errorCode={errorCode}
            errorMessage={errorMessage}
            errorDetails={errorDetails}
            fileProgresses={fileProgresses}
            usedBytes={usedBytes}
            maxStorageGb={storageUsage?.max_storage_gb || 0}
            onDismiss={handleDismiss}
            onManageAssets={() => { onClose(); navigate("/profile"); }}
            onOpenCatalog={() => { handleDismiss(); dispatch(setActivePanel("files")); }}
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
            isPreflightQuotaExceeded={isPreflightQuotaExceeded}
            isFileSizeExceeded={isFileSizeExceeded}
            maxFileSizeBytes={maxFileSizeBytes}
            totalSelectedSize={totalSelectedSize}
            remainingBytes={remainingBytes}
            uploadValidationError={uploadValidationError}
            buttonConfig={buttonConfig}
            isAnalyzing={isAnalyzing}
            onFormatChange={handleFormatSelect}
            onFilesChange={(newFiles) => {
              setUploadValidationError(null);
              setFiles((prev) => {
                const combined = [...prev];
                newFiles.forEach((nf) => {
                  if (!combined.some((f) => f.name === nf.name)) {
                    combined.push(nf);
                  }
                });
                return combined;
              });
            }}
            onRemoveFile={removeFile}
            onUpload={handleUpload}
          />
        )}

        {(phase === "preparing" || phase === "uploading" || phase === "processing") && (
          <UploadProgress
            phase={phase}
            uploadPct={uploadPct}
            processingPct={processingPct}
            fileProgresses={fileProgresses}
            taskProgresses={uploadState?.taskProgresses}
            taskStatuses={uploadState?.taskStatuses}
            taskMeta={uploadState?.taskMeta}
            isResuming={isResuming}
            fileCount={files.length}
            buttonLabel={buttonConfig.label}
            onCancel={() => { if (sessionId) dispatch(cancelUpload({ sessionId }) as any); }}
            onCancelAsset={(assetId) => {
              if (sessionId) dispatch(cancelUpload({ sessionId, assetIds: [assetId] }) as any);
            }}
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
