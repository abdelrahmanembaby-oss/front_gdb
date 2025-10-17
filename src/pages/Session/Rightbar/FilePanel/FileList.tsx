import React from "react";
import { Skeleton } from "@heroui/react";
import type { UploadedFile } from "../../../../types/UploadedFile";
import { FileItem } from "./FileItem";

interface FileListProps {
  files: UploadedFile[];
  isLoading: boolean;
  isTemp?: boolean;
  selectedLayers: UploadedFile[];
  downloadProgress: Record<string, number | null>;
  onToggleSelection: (file: UploadedFile) => void;
  onViewTable: (file: UploadedFile) => void;
  onViewMap: (file: UploadedFile) => void;
  onMakePermanent: (file: UploadedFile) => void;
  onDownload: (filename: string) => void;
  onDelete: (filename: string, isTemp: boolean) => void;
}

export const FileList: React.FC<FileListProps> = ({
  files,
  isLoading,
  isTemp = false,
  selectedLayers,
  downloadProgress,
  onToggleSelection,
  onViewTable,
  onViewMap,
  onMakePermanent,
  onDownload,
  onDelete,
}) => {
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
          isTemp={isTemp}
          isSelected={selectedLayers.some((f) => f.name === file.name)}
          downloadProgress={downloadProgress[file.name] ?? null}
          onToggleSelection={() => onToggleSelection(file)}
          onViewTable={() => onViewTable(file)}
          onViewMap={() => onViewMap(file)}
          onMakePermanent={() => onMakePermanent(file)}
          onDownload={() => onDownload(file.name)}
          onDelete={() => onDelete(file.name, isTemp)}
        />
      ))}
    </ul>
  );
};