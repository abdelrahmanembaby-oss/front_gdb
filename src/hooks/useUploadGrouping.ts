import { useState, useEffect, useCallback } from "react";
import { 
  handleFileRenaming, 
  buildGroupsByRawBasename, 
  validateGroupsPerRaw, 
  getMissingExts, 
  rawBasename 
} from "../utils/uploadUtils";
import type { FormatConfig } from "../types/upload.types";
import { UploadTaskManager } from "../services/UploadTaskManager";
export const useUploadGrouping = (
  sessionId: string | undefined,
  selectedFormat: string,
  supportedFormats: Record<string, FormatConfig>,
  existingFilenames: string[],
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

  const storageKey = `upload_file_metadata_${sessionId}`;
  const [hasCleared, setHasCleared] = useState(false);

  // Session storage sync - Store full file metadata instead of just names
  useEffect(() => {
    if (!sessionId) return;
    try {
      if (!files.length) {
        // Only restore if we haven't explicitly cleared in this session
        if (hasCleared) return;

        const raw = sessionStorage.getItem(storageKey);
        if (raw) {
          const fileMetadata: Array<{ name: string; size: number; type: string; lastModified: number }> = JSON.parse(raw);
          if (fileMetadata.length) {
            // Create File objects from cached metadata
            const restoredFiles = fileMetadata.map(meta => {
              // Create a placeholder File-like object with metadata
              const file = new File([], meta.name, { type: meta.type, lastModified: meta.lastModified });
              // Augment with size (File API doesn't allow setting size directly)
              Object.defineProperty(file, 'size', { value: meta.size, writable: false });
              Object.defineProperty(file, '__placeholder', { value: true, writable: false });
              return file;
            });
            setFiles(restoredFiles);
          }
        }
      } else {
        // If we have files, we definitely haven't cleared them now
        setHasCleared(false);
        // Cache full file metadata
        const fileMetadata = files.map(f => ({
          name: f.name,
          size: f.size,
          type: f.type,
          lastModified: f.lastModified
        }));
        sessionStorage.setItem(storageKey, JSON.stringify(fileMetadata));
      }
    } catch (e) {
      console.warn("Failed to sync sessionStorage", e);
    }
  }, [files, sessionId, storageKey, hasCleared]);

  const clearFiles = useCallback(() => {
    setHasCleared(true);
    setFiles([]);
    setCompleteGroups([]);
    setIncompleteGroups([]);
    setFailedDetails({});
    setCompletedGroupNames({});
    setMissingExts([]);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey]);

  const validateAndPrepare = useCallback(() => {
    const realFiles = files.filter((f: any) => !f?.__placeholder);
    if (!realFiles.length) return null;

    // Filter out existing filenames that are part of the current active upload
    // This allows resuming without triggering the "Files will be renamed" collision modal.
    // existingFilenames contains asset names (stems like "dem"), while fileProgresses
    // contains full filenames (like "dem.tif") — compare by stem to avoid mismatches.
    const currentUploadStems = new Set(
      UploadTaskManager.instance.getState(sessionId || "").fileProgresses
        .map(f => f.filename.replace(/\.[^/.]+$/, "").toLowerCase())
    );
    const trulyExistingFilenames = existingFilenames.filter(
      name => !currentUploadStems.has(name.toLowerCase())
    );

    const { renamedFiles, renameMessages, renameMap } = handleFileRenaming(realFiles, trulyExistingFilenames);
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
    if (selectedFormat === "raster_zarr") {
      renamedFiles.forEach(f => {
        const rel = (f as any).webkitRelativePath as string | undefined;
        if (rel) {
          const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
          if (match) {
            const original = match[2] || "";
            const folder = renameMap?.[original.toLowerCase()] || original;
            if (completed.includes(folder.toLowerCase())) filesToUpload.push(f);
          }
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
  }, [files, existingFilenames, selectedFormat, supportedFormats, primaryExt, requiredFiles]);

  const startUploadProcess = useCallback((onFilesUploaded: () => void) => {
    const prepared = validateAndPrepare();
    if (!prepared) return;

    const { filesToUpload, completed, displayMap, renameMessages: msgs } = prepared;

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
          onFilesUploaded
        );
      }
    }
  }, [validateAndPrepare, sessionId, primaryExt, selectedFormat]);

  const confirmRenameUpload = useCallback((onFilesUploaded: () => void) => {
    if (pendingUpload && sessionId) {
      UploadTaskManager.instance.startUpload(
        sessionId,
        pendingUpload.files,
        primaryExt,
        selectedFormat,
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
