import React from "react";
import type { SessionFile } from "../../../../types/session.types";
import { FileItem } from "./FileItem";
import type { FileType } from "@/utils/files";
import type { MapConfig } from "../../../../types/map.types";
import { MapConfigItem } from "./MapConfigItem";

interface FileListProps {
  files: SessionFile[];
  mapConfigs: MapConfig[];
  supportedFormats: Record<string, string[]>;
  selectedLayerKeys: Set<string>;
  onViewTable: (file: SessionFile) => void;
  onViewMetadata: (file: SessionFile) => void;
  onDownload: (file: SessionFile) => void;
  onRename: (file: SessionFile) => void;
  onDelete: (file: SessionFile) => void;
  onAssignCrs: (file: SessionFile) => void;
}

export const FileList: React.FC<FileListProps> = ({
  files,
  mapConfigs,
  supportedFormats,
  selectedLayerKeys,
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
  onAssignCrs,
}) => {
  return (
    <ul className="space-y-2">
      {/* 🚀 Thematic Map Configs (Virtual UI-only layers) */}
      {mapConfigs.map((config) => (
        <MapConfigItem
          key={config.id}
          mapConfig={config}
        />
      ))}

      {/* 🚀 Physical Assets */}
      {files.map((file) => (
        <FileItem
          key={file.asset_id}
          file={file}
          supportedFormats={supportedFormats[file.kind as FileType] || []}
          isSelected={selectedLayerKeys.has(file.asset_id)}
          onViewTable={() => onViewTable(file)}
          onViewMetadata={() => onViewMetadata(file)}
          onDownload={() => onDownload(file)}
          onRename={() => onRename(file)}
          onDelete={() => onDelete(file)}
          onAssignCrs={() => onAssignCrs(file)}
        />
      ))}
    </ul>
  );
};
