import type { FormatConfig } from "../types/upload.types";
import { getBasename } from "./files";

/**
 * Mirror of the backend sanitize_filename + normalize_filename logic.
 * Applied to incoming filenames BEFORE collision checking so that
 * "my file.tiff" is compared as "my_file.tif" (matching what the server stored).
 */
export const sanitizeFilename = (name: string): string => {
  // Replace spaces and non-alphanumeric chars (except dot, hyphen, underscore) with underscores
  const clean = name.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  // Normalize .tiff → .tif
  return clean.replace(/\.tiff$/i, ".tif");
};

export const formatMs = (ms: number): string => {
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(2)} s`;
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${m}m ${rem}s`;
};

export const getAcceptedFileTypes = (
  format: string,
  supportedFormats: Record<string, FormatConfig>
): string => {
  const cfg = supportedFormats[format];
  if (!cfg) return "";

  return [
    cfg.primaryExt,
    ...(cfg.alternatePrimaryExts || []),
    ...cfg.required,
    ...(cfg.optional || []),
  ].join(",");
};

export const rawBasename = (name: string): string => name.replace(/\.[^.]+$/, "");

export const extOf = (name: string): string => {
  const lastDot = name.lastIndexOf(".");
  return lastDot === -1 ? "" : name.slice(lastDot).toLowerCase();
};

/**
 * Normalizes file extensions before processing (e.g., .tiff -> .tif)
 * This is fast as it only creates a new File reference, no data is copied.
 */
export const normalizeFileExtensions = (files: File[]): File[] => {
  return files.map((f) => {
    if (f.name.toLowerCase().endsWith(".tiff")) {
      const newName = f.name.replace(/\.tiff$/i, ".tif");
      return new File([f], newName, {
        type: f.type,
        lastModified: f.lastModified,
      });
    }
    return f;
  });
};

export type UploadGroup = {
  files: File[];
  exts: Set<string>;
  displayNames: Set<string>;
  isZarr: boolean;
};

const getGdbFolderName = (f: File): string | null => {
  const rel = (f as any).webkitRelativePath as string | undefined;
  if (!rel) return null;
  const match = rel.match(/(^|\/)([^/]+\.gdb)\//i);
  return match ? match[2] : null;
};

export const buildGroupsByRawBasename = (
  fileList: File[],
  renameMap?: Record<string, string>
): Record<string, UploadGroup> => {
  const hasZarr = fileList.some(
    (f) =>
      ((f as any).webkitRelativePath as string | undefined)?.includes(".zarr/")
  );

  // GDB directory upload: group all files under the same .gdb folder
  const hasGdb = fileList.some((f) => getGdbFolderName(f) !== null);

  if (hasGdb) {
    const groups: Record<string, UploadGroup> = {};
    fileList.forEach((f) => {
      const originalFolderName = getGdbFolderName(f) || "";
      const folderName = renameMap?.[originalFolderName.toLowerCase()] || originalFolderName;
      const key = folderName.toLowerCase();
      if (!groups[key]) {
        groups[key] = { files: [], exts: new Set(), displayNames: new Set(), isZarr: false };
      }
      groups[key].files.push(f);
      groups[key].exts.add(".gdb");
      groups[key].displayNames.add(folderName);
    });
    return groups;
  }

  if (hasZarr) {
    const groups: Record<string, UploadGroup> = {};
    fileList.forEach((f) => {
      const rel = (f as any).webkitRelativePath as string | undefined;
      if (rel) {
        const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
        if (match) {
          const originalFolderName = match[2] || "";
          const folderName = renameMap?.[originalFolderName.toLowerCase()] || originalFolderName;
          const key = folderName.toLowerCase();
          if (!groups[key]) {
            groups[key] = { files: [], exts: new Set(), displayNames: new Set(), isZarr: true };
          }
          groups[key].files.push(f);
          groups[key].exts.add(".zarr");
          groups[key].displayNames.add(folderName);
        }
      }
    });
    return groups;
  }

  const groups: Record<string, UploadGroup> = {};
  fileList.forEach((f) => {
    const raw = rawBasename(f.name);
    const key = raw.toLowerCase();
    if (!groups[key]) {
      groups[key] = { files: [], exts: new Set(), displayNames: new Set(), isZarr: false };
    }
    groups[key].files.push(f);
    const ext = extOf(f.name);
    groups[key].exts.add(ext);
    groups[key].displayNames.add(f.name);
  });
  return groups;
};

export const validateGroupsPerRaw = (
  groups: Record<string, UploadGroup>,
  primaryExt: string,
  primaryExts: string[],
  requiredFiles: string[]
): {
  completed: string[];
  failed: string[];
  details: Record<string, string[]>;
  displayMap: Record<string, string[]>;
} => {
  const required = (requiredFiles || []).map((r) => r.toLowerCase());
  const primarySet = (primaryExts || []).map((ext) => ext.toLowerCase());
  const completed: string[] = [];
  const failed: string[] = [];
  const details: Record<string, string[]> = {};
  const displayMap: Record<string, string[]> = {};

  Object.keys(groups).forEach((key) => {
    const group = groups[key];
    const isZarrGroup = group.isZarr === true;

    if (isZarrGroup) {
      displayMap[key] = Array.from(group.displayNames);
    } else {
      const allNames = Array.from(group.displayNames);
      const primaryFiles = allNames.filter((name) => primarySet.includes(extOf(name)));
      displayMap[key] = primaryFiles.length > 0 ? primaryFiles : allNames;
    }

    if (isZarrGroup) {
      if (group.files.length > 0) {
        completed.push(key);
      } else {
        failed.push(key);
        details[key] = ["No files found in ZARR folder"];
      }
    } else {
      const provided = Array.from(group.exts);
      const missing = required.filter((ext) => !provided.includes(ext));
      const hasPrimary = primarySet.length === 0 || primarySet.some((ext) => provided.includes(ext));
      if (hasPrimary && missing.length === 0) {
        completed.push(key);
      } else {
        failed.push(key);
        const missingList = [...missing];
        if (!hasPrimary && primarySet.length > 0) {
          missingList.unshift(primarySet.join(" or "));
        }
        details[key] = missingList;
      }
    }
  });

  return { completed, failed, details, displayMap };
};

export const getMissingExts = (
  files: File[],
  requiredFiles: string[],
  selectedFormat: string,
  primaryExts: string[]
): string[] => {
  if (selectedFormat === "ZARR") return [];
  const providedExts = files.map((f) => extOf(f.name));
  const missing = (requiredFiles || []).filter((ext) => !providedExts.includes(ext.toLowerCase()));
  if (primaryExts?.length) {
    const primaryOk = primaryExts.some((ext) => providedExts.includes(ext.toLowerCase()));
    if (!primaryOk) {
      missing.unshift(primaryExts.join(" or "));
    }
  }
  return missing;
};

export const handleFileRenaming = (
  files: File[],
  existingFiles: { name: string; kind: string; file_format: string }[]
): { renamedFiles: File[]; renameMessages: string[]; renameMap?: Record<string, string> } => {
  // 1. Map existing files for fast lookup
  const existingByFullName = new Set(existingFiles.map(f => f.name.toLowerCase()));
  
  // Stems of existing primary files grouped by kind
  const primaryStemsByKind: Record<string, Set<string>> = {};
  existingFiles.forEach(f => {
    // Primary files are identified by being cog, geoparquet, or NOT a sidecar
    // In the new model, file_format represents the format.
    // For now we keep the logic of identifying 'important' files to avoid stem collisions.
    const isPrimary = f.file_format === "cog" || f.file_format === "geoparquet" || f.file_format === "shp" || f.file_format === "csv"; 
    // Actually, any existing file with a name is a collision candidate for 'existingByFullName'.
    // primaryStemsByKind is used for a more specific 'stem' collision.
    if (isPrimary) {
      if (!primaryStemsByKind[f.kind]) primaryStemsByKind[f.kind] = new Set();
      primaryStemsByKind[f.kind].add(rawBasename(f.name).toLowerCase());
    }
  });

  // GDB directory upload: detect and handle collision on folder name
  const hasGdbUpload = files.some(f => getGdbFolderName(f) !== null);

  if (hasGdbUpload) {
    const byFolder = new Map<string, File[]>();
    for (const f of files) {
      const folder = getGdbFolderName(f) || "";
      if (!folder) continue;
      if (!byFolder.has(folder)) byFolder.set(folder, []);
      byFolder.get(folder)!.push(f);
    }

    const renameMessages: string[] = [];
    const renameMap: Record<string, string> = {};

    for (const [folder] of byFolder.entries()) {
      let newFolder = sanitizeFilename(folder);
      let n = 1;
      while (existingByFullName.has(newFolder.toLowerCase())) {
        const baseWithoutExt = folder.replace(/\.gdb$/i, "");
        newFolder = `${baseWithoutExt} (${n++}).gdb`;
      }
      if (newFolder !== folder) {
        renameMessages.push(`${folder} ➜ ${newFolder}`);
        renameMap[folder.toLowerCase()] = newFolder;
      }
      existingByFullName.add(newFolder.toLowerCase());
    }

    return { renamedFiles: files, renameMessages, renameMap };
  }

  const hasZarr = files.some(f =>
    ((f as any).webkitRelativePath as string | undefined)?.includes(".zarr/") ||
    f.name.toLowerCase().endsWith(".zarr")
  );

  if (hasZarr) {
    const byStore = new Map<string, File[]>();
    for (const f of files) {
      const rel = (f as any).webkitRelativePath as string | undefined;
      const store =
        rel?.match(/(^|\/)([^/]+\.zarr)(?=\/)/)?.[2] ||
        rel?.split("/")?.[0] ||
        (f.name.toLowerCase().endsWith(".zarr") ? f.name : "");
      if (!store) continue;
      if (!byStore.has(store)) byStore.set(store, []);
      byStore.get(store)!.push(f);
    }

    const renameMessages: string[] = [];
    const renameMap: Record<string, string> = {};

    for (const [store] of byStore.entries()) {
      let newStore = sanitizeFilename(store);
      let n = 1;

      const stem = rawBasename(newStore).toLowerCase();
      while (existingByFullName.has(newStore.toLowerCase()) || (primaryStemsByKind["raster"]?.has(stem))) {
        const baseWithoutExt = store.replace(/\.zarr$/i, "");
        newStore = `${baseWithoutExt} (${n++}).zarr`;
      }
      
      if (newStore !== store) {
        renameMessages.push(`${store} ➜ ${newStore}`);
        renameMap[store.toLowerCase()] = newStore;
      }
      existingByFullName.add(newStore.toLowerCase());
    }

    files.forEach((f) => {
      const rel = (f as any).webkitRelativePath as string | undefined;
      if (rel) {
        const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
        if (match) {
          const originalStore = match[2] || "";
          const newStore = renameMap[originalStore.toLowerCase()];
          if (newStore) (f as any).__renamedFolderName = newStore;
        }
      }
    });

    return { renamedFiles: files, renameMessages, renameMap };
  }

  // 2. Standard File Logic
  // Group by sanitized basename so "my file" and "my_file" share the same group
  const fileGroups: Record<string, File[]> = {};
  files.forEach((file) => {
    const base = rawBasename(sanitizeFilename(file.name));
    if (!fileGroups[base]) fileGroups[base] = [];
    fileGroups[base].push(file);
  });

  const renamedFiles: File[] = [];
  const renameMessages: string[] = [];

  Object.entries(fileGroups).forEach(([base, fileList]) => {
    // Collision check: compare sanitized filename against server-stored (already sanitized) names
    const hasLiteralConflict = fileList.some(f =>
      existingByFullName.has(sanitizeFilename(f.name).toLowerCase())
    );

    if (hasLiteralConflict) {
      let count = 1;
      let newBase = `${base} (${count})`;

      while (fileList.some(f => {
               const ext = extOf(sanitizeFilename(f.name));
               return existingByFullName.has(`${newBase}${ext}`.toLowerCase());
             })) {
        count++;
        newBase = `${base} (${count})`;
      }

      fileList.forEach((f) => {
        const ext = extOf(sanitizeFilename(f.name));
        const newFileName = `${newBase}${ext}`;
        renameMessages.push(`${f.name} ➜ ${newFileName}`);
        renamedFiles.push(new File([f], newFileName, { type: f.type }));
        existingByFullName.add(newFileName.toLowerCase());
      });
    } else {
      renamedFiles.push(...fileList);
      fileList.forEach((f) => {
        existingByFullName.add(sanitizeFilename(f.name).toLowerCase());
      });
    }
  });

  return { renamedFiles, renameMessages };
};
