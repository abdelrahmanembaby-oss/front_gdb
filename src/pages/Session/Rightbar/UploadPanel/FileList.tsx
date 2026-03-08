import React, { useMemo } from "react";
import { FiFile, FiFolder } from "react-icons/fi";
import { type FileListProps } from "../../../../types/upload.types";

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes === 0) return "";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

export const FileList: React.FC<FileListProps> = ({ files, missingExts }) => {
  const displayItems = useMemo(() => {
    if (files.length === 0) return [];

    // Check if any files are from a ZARR folder (have webkitRelativePath with .zarr/)
    const hasZarr = files.some(
      (f) =>
        ((f as any).webkitRelativePath as string | undefined)?.includes(".zarr/")
    );

    if (hasZarr) {
      // Extract unique ZARR folder names and calculate total size per folder
      const zarrFolders = new Map<string, number>();
      files.forEach((f) => {
        const rel = (f as any).webkitRelativePath as string | undefined;
        if (rel) {
          const match = rel.match(/(^|\/)([^/]+\.zarr)(?=\/)/);
          if (match) {
            const folderName = match?.[2] || "";
            zarrFolders.set(folderName, (zarrFolders.get(folderName) || 0) + (f.size || 0));
          }
        }
      });
      return Array.from(zarrFolders.entries()).map(([folder, size]) => ({
        name: folder,
        isFolder: true,
        size,
      }));
    }

    // Check if any files are from a GDB folder (have webkitRelativePath with .gdb/)
    const hasGdb = files.some(
      (f) =>
        ((f as any).webkitRelativePath as string | undefined)?.match(/(^|\/)([^/]+\.gdb)\//i)
    );

    if (hasGdb) {
      const gdbFolders = new Map<string, number>();
      files.forEach((f) => {
        const rel = (f as any).webkitRelativePath as string | undefined;
        if (rel) {
          const match = rel.match(/(^|\/)([^/]+\.gdb)\//i);
          if (match) {
            const folderName = match[2] || "";
            gdbFolders.set(folderName, (gdbFolders.get(folderName) || 0) + (f.size || 0));
          }
        }
      });
      return Array.from(gdbFolders.entries()).map(([folder, size]) => ({
        name: folder,
        isFolder: true,
        size,
      }));
    }

    // For non-directory files, show all files normally
    return files.map((file) => ({
      name: file.name,
      isFolder: false,
      size: file.size || 0,
    }));
  }, [files]);

  if (displayItems.length === 0) return null;

  const totalSize = displayItems.reduce((acc, item) => acc + item.size, 0);

  return (
    <div className="mt-3">
      {/* File count and total size header */}
      <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
        <span>{displayItems.length} {displayItems.length === 1 ? "item" : "items"} selected</span>
        {totalSize > 0 && <span className="tabular-nums">{formatFileSize(totalSize)}</span>}
      </div>

      {/* File list */}
      <div className="border border-gray-200 rounded-lg overflow-hidden bg-gray-50/50">
        <ul className="divide-y divide-gray-100 max-h-32 overflow-y-auto overflow-x-hidden">
          {displayItems.map((item, idx) => (
            <li
              key={idx}
              className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors w-full min-w-0"
            >
              {item.isFolder ? (
                <FiFolder className="text-amber-500 flex-shrink-0" size={14} />
              ) : (
                <FiFile className="text-gray-400 flex-shrink-0" size={14} />
              )}
              <span className="flex-1 truncate min-w-0" title={item.name}>
                {item.name}
              </span>
              {item.size > 0 && (
                <span className="text-xs text-gray-400 tabular-nums flex-shrink-0 ml-auto">
                  {formatFileSize(item.size)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* Missing extensions warning */}
      {missingExts.length > 0 && (
        <div className="mt-2 flex items-start gap-1.5 text-xs text-amber-600">
          <span className="flex-shrink-0">⚠</span>
          <span>
            Missing required: <span className="font-medium">{missingExts.join(", ")}</span>
          </span>
        </div>
      )}
    </div>
  );
};
