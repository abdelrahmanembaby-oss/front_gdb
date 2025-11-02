import { selectSelectedLayers } from "@/redux/slices/mapSlice";
import { Skeleton } from "@heroui/react";
import React from "react";
import { useSelector } from "react-redux";
import type { UploadedFile } from "../../../../types/UploadedFile";
import { FileItem } from "./FileItem";

interface FileListProps {
  files: UploadedFile[];
  isLoading: boolean;
  isTemp?: boolean;
  downloadProgress: Record<string, number | null>;
  onViewTable: (file: UploadedFile) => void;
  onDownload: (filename: string) => void;
  onDelete: (filename: string, isTemp: boolean) => void;
}

export const FileList: React.FC<FileListProps> = ({
  files,
  isLoading,
  isTemp = false,
  downloadProgress,
  onViewTable,
  onDownload,
  onDelete,
}) => {
  const selectedLayers = useSelector(selectSelectedLayers);

  if (isLoading) {
    return (
      <ul className="space-y-2">
        {[1, 2, 3].map((i) => (
          <li key={i}>
            <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
          </li>
        ))}
      </ul>
    );
  }

  if (files.length === 0) {
    return (
      <p className="text-gray-400 text-sm">
        {isTemp ? "No temporary files." : "No files uploaded."}
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {files.map((file) => (
        <FileItem
          key={file.name}
          file={file}
          isSelected={selectedLayers.some((f) => f.name === file.name)}
          downloadProgress={downloadProgress[file.name] ?? null}
          onViewTable={() => onViewTable(file)}
          onDownload={() => onDownload(file.name)}
          onDelete={() => onDelete(file.name, isTemp)}
        />
      ))}
    </ul>
  );
};
