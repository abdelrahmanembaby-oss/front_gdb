import type { FormatConfig } from "../types/upload.types";
import { getBasename } from "./files";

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

export const extOf = (name: string): string => name.slice(name.lastIndexOf(".")).toLowerCase();

export type UploadGroup = {
  files: File[];
  exts: Set<string>;
  displayNames: Set<string>;
  isZarr: boolean;
};

export const buildGroupsByRawBasename = (
  fileList: File[],
  renameMap?: Record<string, string>
): Record<string, UploadGroup> => {
  const hasZarr = fileList.some(
    (f) =>
      ((f as any).webkitRelativePath as string | undefined)?.includes(".zarr/")
  );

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
  existingFilenames: string[]
): { renamedFiles: File[]; renameMessages: string[]; renameMap?: Record<string, string> } => {
  const hasZarr =
    files.some(
      (f) =>
        ((f as any).webkitRelativePath as string | undefined)?.includes(
          ".zarr/"
        ) || f.name.toLowerCase().endsWith(".zarr")
    ) || false;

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

    const existingSet = new Set(existingFilenames.map((n) => n.toLowerCase()));
    const renameMessages: string[] = [];
    const renameMap: Record<string, string> = {};

    for (const [store] of byStore.entries()) {
      let newStore = store;
      let n = 1;
      while (existingSet.has(newStore.toLowerCase())) {
        newStore = `${store.replace(/\.zarr$/i, "")} (${n++}).zarr`;
      }
      if (newStore !== store) {
        renameMessages.push(`${store} ➜ ${newStore}`);
        renameMap[store.toLowerCase()] = newStore;
      }
      existingSet.add(newStore.toLowerCase());
    }

    // Store rename mapping on files as a custom property (since webkitRelativePath is read-only)
    files.forEach((f) => {
      const rel = (f as any).webkitRelativePath as string | undefined;
      if (rel) {
        const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
        if (match) {
          const originalStore = match[2] || "";
          const newStore = renameMap[originalStore.toLowerCase()];
          if (newStore) {
            (f as any).__renamedFolderName = newStore;
          }
        }
      }
    });

    // Keep original files unchanged - we'll use renameMap in grouping/matching logic
    return { renamedFiles: files, renameMessages, renameMap };
  }

  const existingFilenamesSet = new Set(
    existingFilenames
      .map((name) => getBasename(name)?.toLowerCase())
      .filter(Boolean) as string[]
  );

  const fileGroups: Record<string, File[]> = {};
  files.forEach((file) => {
    const parts = file.name.split(".");
    parts.pop();
    const base = parts.join(".");
    if (!fileGroups[base]) fileGroups[base] = [];
    fileGroups[base].push(file);
  });

  const renamedFiles: File[] = [];
  const renameMessages: string[] = [];

  Object.entries(fileGroups).forEach(([base, fileList]) => {
    // Check if ANY file in this group already exists (with full filename including extension)
    const hasConflict = fileList.some((f) => 
      existingFilenamesSet.has(f.name.toLowerCase())
    );
    
    if (hasConflict) {
      let count = 1;
      let newBase = `${base} (${count})`;
      
      // Find a base name that doesn't conflict with any existing file
      // Start with (1) since we already know the base name conflicts
      while (true) {
        // Check if any file with this new base would conflict
        const wouldConflict = fileList.some((f) => {
          const ext = f.name.split(".").pop();
          return existingFilenamesSet.has(`${newBase}.${ext}`.toLowerCase());
        });
        if (!wouldConflict) {
          break;
        }
        count++;
        newBase = `${base} (${count})`;
      }

      renameMessages.push(
        ...fileList.map(
          (f) => `${f.name} ➜ ${newBase}.${f.name.split(".").pop()}`
        )
      );

      fileList.forEach((f) => {
        const ext = f.name.split(".").pop();
        const newFileName = `${newBase}.${ext}`;
        renamedFiles.push(new File([f], newFileName, { type: f.type }));
        existingFilenamesSet.add(newFileName.toLowerCase());
      });
    } else {
      renamedFiles.push(...fileList);
      // Add these filenames to the set to prevent conflicts with subsequent groups
      fileList.forEach((f) => {
        existingFilenamesSet.add(f.name.toLowerCase());
      });
    }
  });

  return { renamedFiles, renameMessages };
};
