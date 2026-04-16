import { useState, useCallback, useEffect } from "react";
import { useDispatch } from "react-redux";
import api from "../axios/Axios";
import { startUpload } from "../redux/slices/uploadThunks";
import type { FormatConfig } from "../types/upload.types";

interface PreflightGroup {
  name: string;
  stem: string;
  files: string[];
  is_complete: boolean;
  missing: string[];
  has_primary: boolean;
}

export const useUploadGrouping = (
  sessionId: string | undefined,
  selectedFormat: string,
  supportedFormats: Record<string, FormatConfig>,
  primaryExt: string,
) => {
  const dispatch = useDispatch();
  
  const [files, setFiles] = useState<File[]>([]);
  const [preflightGroups, setPreflightGroups] = useState<PreflightGroup[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const incompleteGroups = preflightGroups.filter(g => !g.is_complete).map(g => g.stem);
  
  const failedDetails = preflightGroups.reduce((acc, g) => {
    if (!g.is_complete) acc[g.stem] = g.missing;
    return acc;
  }, {} as Record<string, string[]>);

  const missingExts = Array.from(new Set(preflightGroups.flatMap(g => g.missing)));

  const clearFiles = useCallback(() => {
    setFiles([]);
    setPreflightGroups([]);
  }, []);

  const removeFile = useCallback((fileName: string) => {
    setFiles((prev) => prev.filter((f) => f.name !== fileName));
  }, []);

  useEffect(() => {
    if (files.length === 0 || !selectedFormat) {
      setPreflightGroups([]);
      return;
    }

    const analyzeFiles = async () => {
      setIsAnalyzing(true);
      try {
        const { data } = await api.post("/uploads/preflight", {
          filenames: files.map(f => f.name),
          ingestion_type: selectedFormat
        });
        setPreflightGroups(data.groups);
      } catch (err) {
        console.error("Preflight analysis failed", err);
      } finally {
        setIsAnalyzing(false);
      }
    };

    analyzeFiles();
  }, [files, selectedFormat]);

  const startUploadProcess = useCallback((
    onFilesUploaded: () => void,
    currentFormats: Record<string, FormatConfig>,
    filesOverride?: File[],
  ): "validation_failed" | void => {
    const sourceFiles = filesOverride ?? files;

    if (preflightGroups.length === 0 || preflightGroups.some(g => !g.is_complete)) {
      return "validation_failed";
    }

    // Only upload files that belong to complete groups
    const filesToUpload = sourceFiles.filter(f => {
      // In a real app, we'd match the file to its stem from the preflight response
      // For now, we'll keep it simple: if the backend said it's valid, we send it.
      return preflightGroups.some(g => g.is_complete && g.files.includes(f.name));
    });

    if (filesToUpload.length === 0) return "validation_failed";

    if (sessionId) {
      dispatch(startUpload({
        sessionId,
        files: filesToUpload,
        primaryExt,
        selectedFormat,
        supportedFormats: currentFormats,
        onFilesUploaded
      }) as any);
    }
  }, [files, preflightGroups, sessionId, primaryExt, selectedFormat, dispatch]);

  return {
    files,
    setFiles,
    incompleteGroups,
    failedDetails,
    missingExts,
    clearFiles,
    removeFile,
    startUploadProcess,
    isAnalyzing
  };
};
