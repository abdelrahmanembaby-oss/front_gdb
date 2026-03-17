import { Skeleton } from "@heroui/react";
import React, { useMemo } from "react";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { classifyFile } from "../../../../utils/files";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { FileItem } from "./FileItem";
import { GdbFileItem } from "./GdbFileItem";
import { MapConfigItem } from "./MapConfigItem";

interface FileListProps {
  files: SessionFile[];
  mapConfigs?: MapConfig[];
  isLoading: boolean;
  searchQuery?: string;
  onViewTable: (file: SessionFile) => void;
  onViewMetadata: (file: SessionFile) => void;
  onDownload: (file: SessionFile) => void;
  onRename: (file: SessionFile) => void;
  onDelete: (file: SessionFile) => void;
}

export const FileList: React.FC<FileListProps> = ({
  files,
  mapConfigs = [],
  isLoading,
  searchQuery = "",
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
}) => {
  const { data: supportedFormats = {} } = useSupportedFormats();

  const sortedFiles = useMemo(() => {
    return [...files].sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }, [files]);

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
      {sortedFiles.map((file) => {
        const isGdb = classifyFile(file.name, {
          kind: file.kind,
          file_format: file.file_format,
          supportedFormats,
        }).isGdb;

        if (isGdb) {
          return (
            <GdbFileItem
              key={file.asset_id}
              file={file}
              onViewTable={onViewTable}
              onViewMetadata={onViewMetadata}
              onDownload={onDownload}
              onRename={onRename}
              onDelete={onDelete}
            />
          );
        }

        return (
          <FileItem
            key={file.asset_id}
            file={file}
            onViewTable={() => onViewTable(file)}
            onViewMetadata={() => onViewMetadata(file)}
            onDownload={() => onDownload(file)}
            onRename={() => onRename(file)}
            onDelete={() => onDelete(file)}
          />
        );
      })}
      {mapConfigs.map((mapConfig) => (
        <MapConfigItem
          key={`map-${mapConfig.id}`}
          mapConfig={mapConfig}
        />
      ))}
    </ul>
  );
};
