import type { FormatConfig } from "../types/upload.types";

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
    ...(cfg.compound || []),
  ].join(",");
};

export const rawBasename = (name: string, compoundExts: string[] = []): string => {
  const lower = name.toLowerCase();
  for (const ce of compoundExts) {
    if (lower.endsWith(ce)) {
      // Strip compound ext (e.g. ".aux.xml"), then strip the remaining single ext
      return name.slice(0, name.length - ce.length).replace(/\.[^.]+$/, "");
    }
  }
  return name.replace(/\.[^.]+$/, "");
};

export const extOf = (name: string, compoundExts: string[] = []): string => {
  const lower = name.toLowerCase();
  for (const ce of compoundExts) {
    if (lower.endsWith(ce)) return ce;
  }
  const lastDot = name.lastIndexOf(".");
  return lastDot === -1 ? "" : name.slice(lastDot).toLowerCase();
};

export const deriveDatasetLabel = (file: { filename: string }): string => {
  const name = file.filename || "Untitled dataset";
  const lower = name.toLowerCase();
  if (lower.endsWith(".aux.xml")) return name.slice(0, -8);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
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
