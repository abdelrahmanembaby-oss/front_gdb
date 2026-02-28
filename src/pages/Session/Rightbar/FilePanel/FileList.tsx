import { Skeleton } from "@heroui/react";
import React from "react";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { classifyFile } from "../../../../utils/files";
import { FileItem } from "./FileItem";
import { GdbFileItem } from "./GdbFileItem";
import { MapConfigItem } from "./MapConfigItem";

interface FileListProps {
  files: SessionFile[];
  mapConfigs?: MapConfig[];
  isLoading: boolean;
  searchQuery?: string;
  onViewTable: (file: SessionFile) => void;
  onDownload: (file: SessionFile) => void;
  onDelete: (file: SessionFile) => void;
  onExportGdbLayer?: (gdbPath: string, layer: string, format: string) => void;
  exportProgress?: Record<string, { status: string; progress: number | null; format?: string; taskId?: number }>;
  onCancelExport?: (gdbPath: string, layer: string) => void;
}

export const FileList: React.FC<FileListProps> = ({
  files,
  mapConfigs = [],
  isLoading,
  searchQuery = "",
  onViewTable,
  onDownload,
  onDelete,
  onExportGdbLayer,
  exportProgress,
  onCancelExport,
}) => {

  if (isLoading) {
    return (
      <ul className="space-y-1.5">
        {[1, 2, 3].map((i) => (
          <li key={i}>
            <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
          </li>
        ))}
      </ul>
    );
  }

  const hasContent = files.length > 0 || mapConfigs.length > 0;

  if (!hasContent) {
    return (
      <p className="text-gray-400 text-sm">
        {searchQuery.trim() ? "No results found." : "No files uploaded."}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5">
      {files.map((file) => (
        classifyFile(file.name, { kind: file.kind, file_format: file.file_format }).isGdb ? (
          <GdbFileItem
            key={file.asset_id}
            file={file}
            onViewTable={onViewTable}
            onDownload={onDownload}
            onDelete={onDelete}
            onExportLayer={onExportGdbLayer}
            exportProgress={exportProgress}
            onCancelExport={onCancelExport}
          />
        ) : (
          <FileItem
            key={file.asset_id}
            file={file}
            onViewTable={() => onViewTable(file)}
            onDownload={() => onDownload(file)}
            onDelete={() => onDelete(file)}
          />
        )
      ))}
      {mapConfigs.map((mapConfig) => (
        <MapConfigItem
          key={`map-${mapConfig.id}`}
          mapConfig={mapConfig}
        />
      ))}
    </ul>
  );
};
