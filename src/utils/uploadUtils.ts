import type { FormatConfig } from "../types/upload.types";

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
    const missing = requiredFiles.filter((ext) => !exts.includes(ext));
    if (missing.length === 0) {
      completed.push(baseName);
    } else {
      failed.push(`${baseName} (missing: ${missing.join(", ")})`);
    }
  });

  return { completed, failed };
};

export const handleFileRenaming = (
  files: File[],
  existingFilenames: string[]
): { renamedFiles: File[]; renameMessages: string[] } => {
  const existingBaseNames = new Set(
    existingFilenames.map((name) =>
      name.split("/").pop()?.split(".")[0].toLowerCase()
    )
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
    let newBase = base;
    let count = 1;

    if (existingBaseNames.has(base.toLowerCase())) {
      do {
        newBase = `${base} (${count++})`;
      } while (existingBaseNames.has(newBase.toLowerCase()));

      renameMessages.push(
        ...fileList.map(
          (file) => `${file.name} ➜ ${newBase}.${file.name.split(".").pop()}`
        )
      );

      fileList.forEach((file) => {
        const ext = file.name.split(".").pop();
        const newName = `${newBase}.${ext}`;
        renamedFiles.push(new File([file], newName, { type: file.type }));
      });

      existingBaseNames.add(newBase.toLowerCase());
    } else {
      renamedFiles.push(...fileList);
    }
  });

  return { renamedFiles, renameMessages };
};
