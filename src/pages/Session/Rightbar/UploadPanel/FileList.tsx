import React, { useMemo } from "react";
import { type FileListProps } from "../../../../types/upload.types";

export const FileList: React.FC<FileListProps> = ({ files, missingExts }) => {
  const displayItems = useMemo(() => {
    if (files.length === 0) return [];

    // Check if any files are from a ZARR folder (have webkitRelativePath with .zarr/)
    const hasZarr = files.some(
      (f) =>
        ((f as any).webkitRelativePath as string | undefined)?.includes(".zarr/")
    );

    if (hasZarr) {
      // Extract unique ZARR folder names
      const zarrFolders = new Set<string>();
      files.forEach((f) => {
        const rel = (f as any).webkitRelativePath as string | undefined;
        if (rel) {
          const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
          if (match) {
            zarrFolders.add(match?.[2] || "");
          }
        }
      });
      return Array.from(zarrFolders).map((folder) => ({ name: folder, isZarr: true }));
    }

    // For non-ZARR files, show all files normally
    return files.map((file) => ({ name: file.name, isZarr: false }));
  }, [files]);

  if (displayItems.length === 0) return null;

  return (
    <div>
      <ul className="text-sm list-disc pl-5 mt-2 text-gray-800">
        {displayItems.map((item, idx) => (
          <li key={idx} className="break-all">{item.isZarr ? "📁" : "📄"} {item.name}</li>
        ))}
      </ul>

      {missingExts.length > 0 && (
        <p className="mt-2 text-sm text-red-600">
          ⚠️ Missing: {missingExts.join(", ")}
        </p>
      )}
    </div>
  );
};
