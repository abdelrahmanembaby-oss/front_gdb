import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { FiX, FiPaperclip, FiAlertCircle, FiCheckCircle, FiXCircle, FiHardDrive, FiLoader } from "react-icons/fi";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { useUploadGrouping } from "../../../../hooks/useUploadGrouping";
import { UploadTaskManager } from "../../../../services/UploadTaskManager";
import type { SessionFile } from "../../../../types/session.types";
import { type UploadPanelProps, type FileProgress } from "../../../../types/upload.types";
import { formatMs, formatBytes } from "../../../../utils/uploadUtils";
import { FileInput } from "./FileInput";
import { FileList } from "./FileList";
import { FormatSelector } from "./FormatSelector";
import { UploadProgress } from "./UploadProgress";
import { type RootState } from "../../../../redux/store";

const UploadPanel: React.FC<UploadPanelProps> = ({ onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  
  // 1. External Config & Data
  const supportedFormatsQuery = useSupportedFormats();
  const supportedFormats = supportedFormatsQuery.data || {};

  const { data: existingFiles = [] } = useQuery<SessionFile[]>({
    queryKey: ["allFiles", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", { params: { session_id: sessionId } });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  // 🚀 Pre-flight Guard: Fetch Storage Usage
  const { data: storageUsage } = useQuery({
    queryKey: ["storageUsage"],
    queryFn: async () => {
      const res = await api.get("/files/storage/usage");
      return res.data;
    },
    enabled: isAuthenticated,
  });

  // 2. Global Upload State (Redux)
  const uploadState = useSelector((state: RootState) =>
    sessionId ? state.upload.sessions[sessionId] : null
  );

  const errorCode = uploadState?.errorCode;
  const errorDetails = uploadState?.errorDetails;
  const errorMessage = uploadState?.errorMessage || errorDetails?.user_message || null;

  // Format Selection State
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
    existingFiles,
    primaryExt,
    requiredFiles
  );

  const [uploadValidationError, setUploadValidationError] = useState<string | null>(null);

  // 4. Derived upload state
  const phase = uploadState?.phase || "idle";
  const uploadPct = uploadState?.uploadPct || 0;
  const processingPct = uploadState?.processingPct || 0;
  const fileProgresses = uploadState?.fileProgresses || [];
  const uploadDurationMs = uploadState?.duration || null;
  
  const isResuming = fileProgresses.some(f => f.isResumed && f.status !== "completed");
  const failedFiles = fileProgresses.filter(f => f.status === "failed").map(f => f.filename);
  const failedFileDetails = fileProgresses.filter(f => f.status === "failed");

  // 🚀 Pre-flight Quota Logic
  const usedBytes = storageUsage?.total_bytes || 0;
  const totalSelectedSize = files.reduce((sum, f) => sum + f.size, 0);
  const quotaLimit = (storageUsage?.max_storage_gb || 0) * 1024 * 1024 * 1024;
  const remainingBytes = storageUsage?.remaining_bytes ?? Math.max(quotaLimit - usedBytes, 0);
  const isPreflightQuotaExceeded = quotaLimit > 0 && totalSelectedSize > remainingBytes;

  // Derive completion groups for success UI
  const displayCompleteGroupsData = React.useMemo(() => {
    if (!["done", "partial_success"].includes(phase) || !fileProgresses.length) {
      return { displayCompleteGroups: [], displayCompletedGroupNames: {} };
    }
    const terminalFiles = fileProgresses.filter(f => f.status === "completed" || f.status === "skipped");
    if (!terminalFiles.length) return { displayCompleteGroups: [], displayCompletedGroupNames: {} };
    const stemMap = new Map<string, string[]>();
    for (const fp of terminalFiles) {
      const stem = fp.filename.replace(/\.[^/.]+$/, "");
      if (!stemMap.has(stem)) stemMap.set(stem, []);
      stemMap.get(stem)!.push(fp.filename);
    }
    return { displayCompleteGroups: Array.from(stemMap.keys()), displayCompletedGroupNames: Object.fromEntries(stemMap.entries()) };
  }, [phase, fileProgresses]);

  const { displayCompleteGroups, displayCompletedGroupNames } = displayCompleteGroupsData;
  const uploadedCount = fileProgresses.filter(f => f.status === "completed").length;
  const skippedCount = fileProgresses.filter(f => f.status === "skipped").length;

  const onFilesUploaded = () => {
    queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
    queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
  };

  useEffect(() => {
    if (phase === "done" || phase === "partial_success") {
      onFilesUploaded();
    }
  }, [phase]);

  const handlePanelClose = () => {
    if (sessionId && ["failed", "canceled", "done"].includes(phase)) {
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

  const hasFiles = files && files.length > 0;
  const isActuallyUploading = sessionId ? UploadTaskManager.instance.isUploading(sessionId) : false;

  const getUploadButtonConfig = () => {
    if (phase === "uploading" && isActuallyUploading) return { label: "Uploading...", disabled: true };
    if (phase === "processing") return { label: "Processing...", disabled: true };
    if (isPreflightQuotaExceeded && phase === "idle") return { label: "Quota Exceeded", disabled: true };
    if (files.length === 0 && phase === "idle") return { label: "Upload", disabled: true };
    return { label: "Upload", disabled: false };
  };
  const buttonConfig = getUploadButtonConfig();

  return (
    <div className="w-80 h-full bg-white shadow-sm flex flex-col font-sans">
      {/* Header */}
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiPaperclip className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Upload Files</h2>
        </div>
        <button onClick={handlePanelClose} className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors">
          <FiX size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {/* 🚀 1. SUCCESS UI */}
        {phase === "done" && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <FiCheckCircle className="text-green-600" size={16} />
                <span className="text-sm font-semibold text-green-700">{uploadedCount > 0 ? "Upload complete" : "Files already existed"}</span>
              </div>
              {uploadDurationMs && <span className="text-[11px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-medium tabular-nums">{formatMs(uploadDurationMs)}</span>}
            </div>
            {(uploadedCount > 0 || skippedCount > 0) && (
              <p className="text-xs text-green-600 ml-6 mb-2">
                {uploadedCount > 0 && `${uploadedCount} file${uploadedCount !== 1 ? "s" : ""} uploaded`}
                {uploadedCount > 0 && skippedCount > 0 && " · "}
                {skippedCount > 0 && `${skippedCount} already existed (skipped)`}
              </p>
            )}
            <Button size="sm" onPress={() => { UploadTaskManager.instance.clear(sessionId!); clearFiles(); setSelectedFormat(""); setPrimaryExt(""); }} className="w-full bg-green-600 hover:bg-green-700 text-white font-medium h-8">Finish</Button>
          </div>
        )}

        {/* 🚀 2. FAILED UI (With Quota Recognition) */}
        {phase === "failed" && (
          <div className={`p-3 border rounded-lg ${errorCode === "STORAGE_QUOTA_EXCEEDED" ? "bg-amber-50 border-amber-200" : "bg-red-50 border-red-200"}`}>
            <div className="flex items-center gap-2 mb-2">
              {errorCode === "STORAGE_QUOTA_EXCEEDED" ? <FiHardDrive className="text-amber-600" size={16} /> : <FiXCircle className="text-red-600" size={16} />}
              <span className={`text-sm font-semibold ${errorCode === "STORAGE_QUOTA_EXCEEDED" ? "text-amber-700" : "text-red-700"}`}>
                {errorCode === "STORAGE_QUOTA_EXCEEDED" ? "Storage Limit Reached" : "Upload failed"}
              </span>
            </div>
            
            <p className={`text-xs ml-6 mb-3 ${errorCode === "STORAGE_QUOTA_EXCEEDED" ? "text-amber-600" : "text-red-600"}`}>
              {errorCode === "STORAGE_QUOTA_EXCEEDED" 
                ? `You are using ${formatBytes(errorDetails?.used_bytes || usedBytes)} of your ${storageUsage?.max_storage_gb}GB limit. Please delete some files to continue.` 
                : (errorMessage || "Something went wrong. Please try again or check your connection.")}
            </p>
            {errorCode !== "STORAGE_QUOTA_EXCEEDED" && failedFileDetails.length > 0 && (
              <div className="ml-6 mb-3 bg-white/60 border border-red-100 rounded-md p-2">
                <p className="text-[11px] text-red-600 font-semibold mb-1">Failed files</p>
                <ul className="space-y-1">
                  {failedFileDetails.map((f) => (
                    <li key={f.filename} className="text-[11px] text-red-700">
                      <span className="font-medium">{f.filename}</span>
                      {f.error && <span className="text-red-500"> — {f.error}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex gap-2 ml-6">
              <Button size="sm" onPress={() => { UploadTaskManager.instance.clear(sessionId!); clearFiles(); setSelectedFormat(""); setPrimaryExt(""); }} className={`flex-1 font-medium h-8 ${errorCode === "STORAGE_QUOTA_EXCEEDED" ? "bg-amber-600 hover:bg-amber-700" : "bg-red-600 hover:bg-red-700"} text-white`}>
                {errorCode === "STORAGE_QUOTA_EXCEEDED" ? "Dismiss" : "Clear & Retry"}
              </Button>
              {errorCode === "STORAGE_QUOTA_EXCEEDED" && (
                <Button
                  size="sm"
                  variant="bordered"
                  onPress={() => {
                    onClose();
                    navigate("/profile");
                  }}
                  className="flex-1 border-amber-200 text-amber-700 h-8"
                >
                  Manage Assets
                </Button>
              )}
            </div>
          </div>
        )}

        {/* 🚀 3. CANCELED UI */}
        {phase === "canceled" && (
          <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
            <div className="flex items-center gap-2 mb-3">
              <FiXCircle className="text-gray-500" size={16} />
              <span className="text-sm font-medium text-gray-600">Upload canceled</span>
            </div>
            <Button size="sm" onPress={() => { UploadTaskManager.instance.clear(sessionId!); clearFiles(); setSelectedFormat(""); setPrimaryExt(""); }} className="w-full bg-gray-500 hover:bg-gray-600 text-white font-medium h-8">Clear All</Button>
          </div>
        )}

        {/* 🚀 4. PARTIAL SUCCESS UI */}
        {phase === "partial_success" && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2"><FiAlertCircle className="text-amber-600" size={16} /><span className="text-sm font-semibold text-amber-700">Partial upload</span></div>
            </div>
            <p className="text-xs text-amber-700 ml-6 mb-2">{fileProgresses.filter(f => f.status === "completed").length} file(s) success, {failedFiles.length} failed.</p>
            {failedFileDetails.length > 0 && (
              <div className="ml-6 mb-2 bg-amber-50 border border-amber-200 rounded-md p-2">
                <p className="text-[11px] text-amber-700 font-semibold mb-1">Failed files</p>
                <ul className="space-y-1">
                  {failedFileDetails.map((f) => (
                    <li key={f.filename} className="text-[11px] text-amber-800">
                      <span className="font-medium">{f.filename}</span>
                      {f.error && <span className="text-amber-700"> — {f.error}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex gap-2 ml-6"><Button size="sm" onPress={handleUpload} className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-medium h-8">Retry</Button><Button size="sm" variant="bordered" onPress={() => { UploadTaskManager.instance.clear(sessionId!); clearFiles(); setSelectedFormat(""); setPrimaryExt(""); }} className="flex-1 border-amber-200 text-amber-700 h-8">Dismiss</Button></div>
          </div>
        )}

        {/* 🚀 5. IDLE SELECTION UI */}
        {phase === "idle" && (
          <>
            <FormatSelector selectedFormat={selectedFormat} onFormatChange={handleFormatSelect} supportedFormats={supportedFormats} />
            {selectedFormat && (
              <>
                <FileInput selectedFormat={selectedFormat} supportedFormats={supportedFormats} onFileChange={(f) => { setUploadValidationError(null); setFiles(f); }} />
                <FileList files={files} missingExts={missingExts} />
                
                {/* 🚀 Proactive Quota Warning */}
                {isPreflightQuotaExceeded && (
                  <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg animate-in fade-in zoom-in duration-300">
                    <div className="flex items-center gap-2 mb-1.5">
                      <FiHardDrive className="text-amber-600" size={14} />
                      <span className="text-xs font-bold text-amber-700 uppercase tracking-tight">Storage Limit Warning</span>
                    </div>
                    <p className="text-[11px] text-amber-600 leading-relaxed">
                      This upload requires <strong>{formatBytes(totalSelectedSize)}</strong>, but you only have <strong>{formatBytes(remainingBytes)}</strong> available.
                    </p>
                  </div>
                )}

                {selectedFormat && (hasFiles || phase !== "idle") && (
                  <div className="flex gap-2 mt-4">
                    <Button onPress={handleUpload} isDisabled={buttonConfig.disabled} className={`flex-1 ${buttonConfig.disabled ? "bg-gray-300" : "bg-gray-900 hover:bg-gray-800"} text-white font-medium transition-colors`}>
                      {buttonConfig.label}
                    </Button>
                  </div>
                )}
                {uploadValidationError && <div className="mt-3 flex items-start gap-1.5 p-2.5 bg-red-50 border border-red-200 rounded-lg"><FiAlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={13} /><p className="text-xs text-red-700">{uploadValidationError}</p></div>}
                {incompleteGroups.length > 0 && (
                  <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-center gap-2 mb-2"><FiAlertCircle className="text-amber-600" size={16} /><span className="text-sm font-semibold text-amber-700">Missing required files</span></div>
                    <ul className="space-y-1.5 ml-6">{Object.entries(failedDetails).map(([key, missing]) => (<li key={key} className="text-xs text-amber-700"><span className="font-medium">{completedGroupNames[key] || key}</span><span className="text-amber-600"> — needs: {missing.join(", ")}</span></li>))}</ul>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* 🚀 6. PROGRESS UI */}
        {(phase === "preparing" || phase === "uploading" || phase === "processing") && selectedFormat && (
          <div className="mt-2">
            <div className="flex gap-2 mb-4">
              <Button isDisabled={true} className="flex-1 bg-gray-300 text-white font-medium transition-colors">
                {phase === "preparing" ? "Preparing..." : buttonConfig.label}
              </Button>
              <Button 
                onPress={() => { if (sessionId) UploadTaskManager.instance.cancelUpload(sessionId, files); }} 
                variant="bordered" 
                className="flex-1 border-red-300 text-red-600 hover:bg-red-50"
              >
                Cancel
              </Button>
            </div>
            {phase === "preparing" && (
              <div className="flex flex-col items-center justify-center py-8 space-y-4">
                <FiLoader className="text-blue-500 animate-spin" size={32} />
                <p className="text-sm text-gray-600 font-medium">Preparing your upload...</p>
                <p className="text-xs text-gray-400 text-center px-4">
                  Initializing {files.length} {files.length === 1 ? "file" : "files"}. This may take a moment.
                </p>
              </div>
            )}
            {isResuming && phase === "uploading" && <div className="flex items-center gap-2 mb-3 p-2 bg-blue-50 border border-blue-200 rounded-lg"><span className="text-blue-500 text-sm">↻</span><p className="text-xs text-blue-700">Resuming previous upload...</p></div>}
            {phase !== "preparing" && <UploadProgress uploadPct={uploadPct} processingPct={processingPct} phase={phase} fileProgresses={fileProgresses} />}
          </div>
        )}
      </div>

      <Modal size="md" isOpen={showRenameModal} onClose={() => setShowRenameModal(false)} scrollBehavior="inside">
        <ModalContent className="w-full">
          <ModalHeader className="pb-2"><div className="flex items-center gap-2"><FiAlertCircle className="text-amber-500" size={20} /><h3 className="text-base font-semibold text-gray-800">Files will be renamed</h3></div></ModalHeader>
          <ModalBody className="py-3"><p className="text-sm text-gray-600 mb-3">These files already exist in your session and will be uploaded with new names:</p><div className="bg-gray-50 border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto"><ul className="space-y-2">{renameMessages.map((msg, idx) => (<li key={idx} className="text-sm text-gray-700 flex items-start gap-2"><span className="text-gray-400 mt-0.5">→</span><span className="break-all">{msg}</span></li>))}</ul></div></ModalBody>
          <ModalFooter className="pt-2 gap-2"><Button variant="light" onPress={() => setShowRenameModal(false)} className="text-gray-600">Cancel</Button><Button color="primary" onPress={() => confirmRenameUpload(onFilesUploaded, supportedFormats)} className="bg-gray-900 hover:bg-gray-800">Upload with new names</Button></ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
};

export default UploadPanel;
