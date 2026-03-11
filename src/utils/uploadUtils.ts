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

/**
 * Returns the normalized stem of a filename, mirroring exactly what the backend
 * stores as asset.name: sanitize_filename(stem).
 *
 * Why stems? The /files API returns asset.name which is the stem (no extension).
 * Applying sanitizeFilename to the stem — not the full filename — means
 * `.strip("_")` correctly removes trailing underscores (e.g. "district (1)" → "district_1").
 * Applying it to the full filename would not strip the stem-trailing-underscore
 * because the string ends with ".geojson", not "_".
 */
const normalizeToStem = (filename: string): string =>
  sanitizeFilename(rawBasename(filename));

export const formatBytes = (bytes: number, decimals: number = 2): string => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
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
  requiredFiles: string[],
  supportsZip: boolean = false
): {
  completed: string[];
  failed: string[];
  details: Record<string, string[]>;
  displayMap: Record<string, string[]>;
} => {
  const required = (requiredFiles || []).map((r) => r.toLowerCase());
  
  // 🚀 Logic: If format supports zip, allow either original primary exts OR .zip
  const primarySet = (primaryExts || []).map((ext) => ext.toLowerCase());
  if (supportsZip && !primarySet.includes(".zip")) {
    primarySet.push(".zip");
  }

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
      
      // 🚀 ZIP Special Case: If we have a .zip and it's allowed, skip 'required' sub-file checks
      // because the sub-files are inside the zip.
      const hasZip = provided.includes(".zip");
      const useZipValidation = supportsZip && hasZip;

      const missing = useZipValidation ? [] : required.filter((ext) => !provided.includes(ext));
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
  primaryExts: string[],
  supportsZip: boolean = false
): string[] => {
  if (selectedFormat === "raster_zarr") return [];
  const providedExts = files.map((f) => extOf(f.name));
  // If this format supports ZIP and the user provided a ZIP, all sub-files are inside it — no missing exts
  if (supportsZip && providedExts.includes(".zip")) return [];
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
  // The /files API returns asset.name which is the STEM (no extension).
  // The backend sets asset.name = sanitize_filename(stem_of_uploaded_file).
  // We mirror that with normalizeToStem so both sides are in the same key space.
  const existingStems = new Set(existingFiles.map(f => normalizeToStem(f.name).toLowerCase()));

  // GDB directory upload: asset name = sanitize_filename(stem of .gdb folder)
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
      const baseStem = sanitizeFilename(folder.replace(/\.gdb$/i, ""));
      let newStem = baseStem;
      let n = 1;
      while (existingStems.has(newStem.toLowerCase())) {
        newStem = `${baseStem} (${n++})`;
      }
      const newFolder = newStem !== baseStem
        ? `${newStem}.gdb`
        : sanitizeFilename(folder);
      if (newFolder !== folder) {
        renameMessages.push(`${folder} ➜ ${newFolder}`);
        renameMap[folder.toLowerCase()] = newFolder;
      }
      existingStems.add(newStem.toLowerCase());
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
      const baseStem = sanitizeFilename(store.replace(/\.zarr$/i, ""));
      let newStem = baseStem;
      let n = 1;
      while (existingStems.has(newStem.toLowerCase())) {
        newStem = `${baseStem} (${n++})`;
      }
      const newStore = newStem !== baseStem
        ? `${newStem}.zarr`
        : sanitizeFilename(store);
      if (newStore !== store) {
        renameMessages.push(`${store} ➜ ${newStore}`);
        renameMap[store.toLowerCase()] = newStore;
      }
      existingStems.add(newStem.toLowerCase());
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

  // Standard file upload.
  // Group by normalized stem — mirrors backend: asset.name = sanitize_filename(stem).
  const fileGroups: Record<string, File[]> = {};
  files.forEach((file) => {
    const stem = normalizeToStem(file.name);
    if (!fileGroups[stem]) fileGroups[stem] = [];
    fileGroups[stem].push(file);
  });

  const renamedFiles: File[] = [];
  const renameMessages: string[] = [];

  Object.entries(fileGroups).forEach(([stem, fileList]) => {
    if (existingStems.has(stem.toLowerCase())) {
      let count = 1;
      let newStem = `${stem} (${count})`;
      while (existingStems.has(newStem.toLowerCase())) {
        count++;
        newStem = `${stem} (${count})`;
      }
      fileList.forEach((f) => {
        const newFileName = `${newStem}${extOf(f.name)}`;
        renameMessages.push(`${f.name} ➜ ${newFileName}`);
        renamedFiles.push(new File([f], newFileName, { type: f.type }));
      });
      existingStems.add(newStem.toLowerCase());
    } else {
      renamedFiles.push(...fileList);
      existingStems.add(stem.toLowerCase());
    }
  });

  return { renamedFiles, renameMessages };
};
