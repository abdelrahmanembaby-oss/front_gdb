import type { UploadedFile } from "../types/UploadedFile";
import { SUPPORTED_FORMATS } from "./data";

const filterToPrimaryFiles = (fileList: UploadedFile[]) => {
  const primaryExts = Object.values(SUPPORTED_FORMATS).map((fmt) =>
    fmt.primaryExt.toLowerCase()
  );

  const seenBaseNames = new Set<string>();

  return fileList.filter((file) => {
    const lowerName = file.name.toLowerCase();
    const ext = "." + (lowerName.split(".").pop() || "");
    const baseName = lowerName.slice(0, -ext.length);

    // If this format has a primary extension rule:
    if (primaryExts.includes(ext)) {
      // If we've already added this base (to avoid duplicates)
      if (seenBaseNames.has(baseName)) return false;
      seenBaseNames.add(baseName);
      return true;
    }

    // For unknown formats — always show them
    const isKnown = Object.values(SUPPORTED_FORMATS).some(
      (fmt) =>
        fmt.primaryExt === ext ||
        fmt.required.includes(ext) ||
        fmt.optional?.includes(ext)
    );

    return !isKnown; // show if it's not part of known multi-file formats
  });
};

export default filterToPrimaryFiles;
