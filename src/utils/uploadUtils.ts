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

  return [cfg.primaryExt, ...cfg.required, ...(cfg.optional || [])].join(",");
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
