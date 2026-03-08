import { useState, useCallback } from "react";
import { 
  handleFileRenaming, 
  buildGroupsByRawBasename, 
  validateGroupsPerRaw, 
  getMissingExts, 
  rawBasename,
  normalizeFileExtensions
} from "../utils/uploadUtils";
import type { FormatConfig } from "../types/upload.types";
import { UploadTaskManager } from "../services/UploadTaskManager";
export const useUploadGrouping = (
  sessionId: string | undefined,
  selectedFormat: string,
  supportedFormats: Record<string, FormatConfig>,
  existingFiles: any[], // Use any for now, matches the session file structure
  primaryExt: string,
  requiredFiles: string[]
) => {
  const [files, setFiles] = useState<File[]>([]);
  const [completeGroups, setCompleteGroups] = useState<string[]>([]);
  const [incompleteGroups, setIncompleteGroups] = useState<string[]>([]);
  const [failedDetails, setFailedDetails] = useState<Record<string, string[]>>({});
  const [completedGroupNames, setCompletedGroupNames] = useState<Record<string, string[]>>({});
  const [missingExts, setMissingExts] = useState<string[]>([]);
  
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameMessages, setRenameMessages] = useState<string[]>([]);
  const [pendingUpload, setPendingUpload] = useState<{
    files: File[];
    completed: string[];
    groupNames: Record<string, string[]>;
  } | null>(null);

  const clearFiles = useCallback(() => {
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setFailedDetails({});
    setCompletedGroupNames({});
    setMissingExts([]);
  }, []);

  const validateAndPrepare = useCallback(() => {
    // 🔹 Normalization: Rename .tiff to .tif before any further logic
    const realFiles = normalizeFileExtensions(files);
    if (!realFiles.length) return null;

    // Filter out existing files that are part of the current active upload
    // to allow resuming without collisions.
    const currentUploadFiles = new Set(
      UploadTaskManager.instance.getState(sessionId || "").fileProgresses
        .map(f => f.filename.toLowerCase())
    );
    
    // We pass rich metadata to allow format-aware collision detection
    const trulyExistingMetadata = (existingFiles || [])
      .filter(f => !currentUploadFiles.has(f.name.toLowerCase()))
      .map(f => ({
        name: f.name,
        kind: f.kind,
        file_format: f.file_format || "raw"
      }));

    const { renamedFiles, renameMessages, renameMap } = handleFileRenaming(realFiles, trulyExistingMetadata);
    const groups = buildGroupsByRawBasename(renamedFiles, renameMap);
    
    const cfg = supportedFormats[selectedFormat];
    const primaryExts = cfg ? [cfg.primaryExt, ...(cfg.alternatePrimaryExts || [])] : [];
    
    const { completed, failed, details, displayMap } = validateGroupsPerRaw(
      groups,
      primaryExt,
      primaryExts,
      requiredFiles,
      cfg?.supportsZip || false
    );

    setCompleteGroups(completed);
    setIncompleteGroups(failed);
    setFailedDetails(details);
    setCompletedGroupNames(displayMap);
    setMissingExts(getMissingExts(renamedFiles, requiredFiles, selectedFormat, primaryExts, cfg?.supportsZip || false));

    const filesToUpload: File[] = [];
    const isDirectoryFormat = selectedFormat === "raster_zarr" || selectedFormat === "container_gdb";
    if (isDirectoryFormat) {
      const dirExtPattern = selectedFormat === "raster_zarr" ? /\.zarr/i : /\.gdb/i;
      renamedFiles.forEach(f => {
        const rel = (f as any).webkitRelativePath as string | undefined;
        if (rel) {
          const match = rel.match(new RegExp(`(^|/)([^/]+${dirExtPattern.source})(?=/)`, "i"));
          if (match) {
            const original = match[2] || "";
            const folder = renameMap?.[original.toLowerCase()] || original;
            if (completed.includes(folder.toLowerCase())) filesToUpload.push(f);
          }
        } else if (selectedFormat === "container_gdb" && f.name.toLowerCase().endsWith(".zip")) {
          // ZIP containing GDB — treat as single-file upload
          const key = rawBasename(f.name).toLowerCase();
          if (completed.includes(key)) filesToUpload.push(f);
        }
      });
    } else {
      renamedFiles.forEach(f => {
        const key = rawBasename(f.name).toLowerCase();
        if (completed.includes(key)) filesToUpload.push(f);
      });
    }

    return { 
        filesToUpload, 
        completed, 
        displayMap, 
        renameMessages: renameMessages || [] 
    };
  }, [files, existingFiles, selectedFormat, supportedFormats, primaryExt, requiredFiles]);

  const startUploadProcess = useCallback((onFilesUploaded: () => void, currentFormats: Record<string, FormatConfig>): "validation_failed" | void => {
    const prepared = validateAndPrepare();
    if (!prepared) return;

    const { filesToUpload, completed, displayMap, renameMessages: msgs } = prepared;

    // Guard: if nothing validated as complete, don't start upload (avoids stuck-at-0% phase)
    if (filesToUpload.length === 0) return "validation_failed";

    if (msgs.length > 0) {
      setRenameMessages(msgs);
      setPendingUpload({ files: filesToUpload, completed, groupNames: displayMap });
      setShowRenameModal(true);
    } else {
      if (sessionId) {
        UploadTaskManager.instance.startUpload(
          sessionId,
          filesToUpload,
          primaryExt,
          selectedFormat,
          currentFormats,
          onFilesUploaded
        );
      }
    }
  }, [validateAndPrepare, sessionId, primaryExt, selectedFormat]);

  const confirmRenameUpload = useCallback((onFilesUploaded: () => void, currentFormats: Record<string, FormatConfig>) => {
    if (pendingUpload && sessionId) {
      UploadTaskManager.instance.startUpload(
        sessionId,
        pendingUpload.files,
        primaryExt,
        selectedFormat,
        currentFormats,
        onFilesUploaded
      );
      setPendingUpload(null);
      setShowRenameModal(false);
    }
  }, [pendingUpload, sessionId, primaryExt, selectedFormat]);

  return {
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
    confirmRenameUpload,
    pendingUpload
  };
};
