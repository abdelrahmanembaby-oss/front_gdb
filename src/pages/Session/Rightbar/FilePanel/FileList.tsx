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

  const groupedFiles = useMemo(() => {
    const isLogical = (f: SessionFile) => !!(f.metadata?.definition?.is_logical || f.metadata?.is_logical);
    const physicalFiles = files.filter(f => !isLogical(f));
    const logicalViews = files.filter(f => isLogical(f));

    const sortedPhysical = [...physicalFiles].sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA;
    });

    const result: SessionFile[] = [];

    sortedPhysical.forEach(root => {
      result.push(root);
      const views = logicalViews.filter(v =>
        v.metadata?.root_asset_id === root.asset_id ||
        v.metadata?.parent_asset_id === root.asset_id
      ).sort((a, b) => {
        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();
        return dateB - dateA;
      });
      result.push(...views);
    });

    const processedIds = new Set(result.map(f => f.asset_id));
    const orphanedViews = logicalViews.filter(v => !processedIds.has(v.asset_id));
    result.push(...orphanedViews);

    return result;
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
      {groupedFiles.map((file) => {
        const isGdb = classifyFile(file.name, {
          kind: file.kind,
          file_format: file.file_format,
          supportedFormats,
        }).isGdb;
        const isLogical = !!(file.metadata?.definition?.is_logical || file.metadata?.is_logical);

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
              depth={isLogical ? 1 : 0}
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
