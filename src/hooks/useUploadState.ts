import { useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { setIsUploading } from "../redux/slices/sessionSlice";
import { UploadTaskManager } from "../services/UploadTaskManager";
import {
  type PersistedUploadState,
  type UploadPhase,
  type FormatConfig,
  type FileProgress,
} from "../types/upload.types";
import { useParams } from "react-router-dom";

export const useUploadState = (
  supportedFormats: Record<string, FormatConfig>
) => {
  const { id: sessionId = "" } = useParams<{ id: string }>();

  const mgr = useMemo(() => UploadTaskManager.instance, []);
  const [selectedFormat, setSelectedFormat] = useState("");
  const [primaryExt, setPrimaryExt] = useState("");
  const [requiredFiles, setRequiredFiles] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [completeGroups, setCompleteGroups] = useState<string[]>([]);
  const [incompleteGroups, setIncompleteGroups] = useState<string[]>([]);
  const [missingExts, setMissingExts] = useState<string[]>([]);
  const [completedGroupNames, setCompletedGroupNames] = useState<Record<string, string[]>>({});
  const [uploadDurationMs, setUploadDurationMs] = useState<number | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [uploadPct, setUploadPct] = useState(0);
  const [processingPct, setProcessingPct] = useState(0);
  const [isResuming, setIsResuming] = useState(false);
  const [fileProgresses, setFileProgresses] = useState<FileProgress[]>([]);
  const [failedFiles, setFailedFiles] = useState<string[]>([]);
  const dispatch = useDispatch();
  const busy = phase === "uploading" || phase === "processing";

  useEffect(() => {
    dispatch(setIsUploading(busy));
  }, [busy, setIsUploading]);

  useEffect(() => {
    const unsub = mgr.subscribe(sessionId, (s: PersistedUploadState) => {
      setPhase(s.phase);
      setUploadPct(s.uploadPct);
      setProcessingPct(s.processingPct);
      setIsResuming(s.isResuming ?? false);
      setFileProgresses(s.fileProgresses ?? []);
      setFailedFiles(s.failedFiles ?? []);

      if (!selectedFormat && s.selectedFormat) {
        setSelectedFormat(s.selectedFormat);
      }

      if (!primaryExt && s.primaryExt) {
        setPrimaryExt(s.primaryExt);
        const fmt = Object.entries(supportedFormats).find(
          ([, v]) => v.primaryExt === s.primaryExt
        )?.[0];
        if (fmt) {
          const cfg = supportedFormats[fmt];
          const required = cfg.alternatePrimaryExts?.length
            ? cfg.required
            : [cfg.primaryExt, ...cfg.required];
          setRequiredFiles(required);
        }
      }

      if (s.completedGroups.length && completeGroups.length === 0) {
        setCompleteGroups(s.completedGroups);
      }
      if (Object.keys(s.completedGroupNames).length && Object.keys(completedGroupNames).length === 0) {
        setCompletedGroupNames(s.completedGroupNames);
      }

      if (s.totalMs !== null) {
        setUploadDurationMs(s.totalMs);
      } else if (s.uploadMs !== null) {
        setUploadDurationMs(s.uploadMs);
      }
    });

    return () => unsub();
  }, [
    mgr,
    sessionId,
    selectedFormat,
    primaryExt,
    supportedFormats,
    completeGroups.length,
    Object.keys(completedGroupNames).length,
  ]);

  const resetLocalState = () => {
    setSelectedFormat("");
    setPrimaryExt("");
    setRequiredFiles([]);
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setMissingExts([]);
    setCompletedGroupNames({});
    setUploadDurationMs(null);
    setPhase("idle");
    setUploadPct(0);
    dispatch(setIsUploading(false));
  };

  return {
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
    uploadDurationMs,
    phase,
    uploadPct,
    processingPct,
    isResuming,
    fileProgresses,
    failedFiles,
    busy,
    resetLocalState,
  };
};
