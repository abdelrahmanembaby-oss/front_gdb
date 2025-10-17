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

export const validateFileGroups = (
  files: File[],
  requiredFiles: string[]
): { completed: string[]; failed: string[] } => {
  const isZarr = requiredFiles.some((e) => e.toLowerCase() === ".zarr");

  if (isZarr) {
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

    if (!byStore.size)
      return { completed: [], failed: ["❌ No .zarr folder detected"] };

    const completedBaseNames = new Set<string>();
    const failedStores: string[] = [];

    for (const [store, fs] of byStore.entries()) {
      if (fs.length) {
        fs.forEach((file) =>
          completedBaseNames.add(
            file.name.replace(/\.[^.]+$/, "").toLowerCase()
          )
        );
      } else {
        failedStores.push(`❌ Incomplete Zarr store: ${store}`);
      }
    }

    return { completed: Array.from(completedBaseNames), failed: failedStores };
  }

  const groupedExts: Record<string, string[]> = {};
  files.forEach((file) => {
    const baseName = file.name.replace(/\.[^.]+$/, "").toLowerCase();
    const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
    if (!groupedExts[baseName]) groupedExts[baseName] = [];
    groupedExts[baseName].push(ext);
  });

  const completed: string[] = [];
  const failed: string[] = [];

  Object.entries(groupedExts).forEach(([baseName, exts]) => {
    const missing = requiredFiles.filter(
      (ext) => !exts.includes(ext.toLowerCase())
    );
    if (missing.length === 0) completed.push(baseName);
    else failed.push(`${baseName} (missing: ${missing.join(", ")})`);
  });

  return { completed, failed };
};

export const handleFileRenaming = (
  files: File[],
  existingFilenames: string[]
): { renamedFiles: File[]; renameMessages: string[] } => {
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

    for (const [store] of byStore.entries()) {
      let newStore = store;
      let n = 1;
      while (existingSet.has(newStore.toLowerCase())) {
        newStore = `${store.replace(/\.zarr$/i, "")} (${n++}).zarr`;
      }
      if (newStore !== store) renameMessages.push(`${store} ➜ ${newStore}`);
      existingSet.add(newStore.toLowerCase());
    }

    return { renamedFiles: files, renameMessages };
  }

  const existingBaseNames = new Set(
    existingFilenames
      .map((name) => getBasename(name)?.split(".")[0].toLowerCase())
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
    let newBase = base,
      count = 1;
    if (existingBaseNames.has(base.toLowerCase())) {
      do newBase = `${base} (${count++})`;
      while (existingBaseNames.has(newBase.toLowerCase()));

      renameMessages.push(
        ...fileList.map(
          (f) => `${f.name} ➜ ${newBase}.${f.name.split(".").pop()}`
        )
      );

      fileList.forEach((f) => {
        const ext = f.name.split(".").pop();
        renamedFiles.push(new File([f], `${newBase}.${ext}`, { type: f.type }));
      });

      existingBaseNames.add(newBase.toLowerCase());
    } else {
      renamedFiles.push(...fileList);
    }
  });

  return { renamedFiles, renameMessages };
};
