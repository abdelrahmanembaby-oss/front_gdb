import React from "react";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { FileList } from "./FileList";

interface FileSectionProps {
  title: string;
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

export const FileSection: React.FC<FileSectionProps> = ({
  title,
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
  return (
    <div>
      {title && <h3 className="text-sm font-semibold text-gray-700 mb-2">{title}</h3>}
      <FileList
        files={files}
        mapConfigs={mapConfigs}
        isLoading={isLoading}
        searchQuery={searchQuery}
        onViewTable={onViewTable}
        onViewMetadata={onViewMetadata}
        onDownload={onDownload}
        onRename={onRename}
        onDelete={onDelete}
      />
    </div>
  );
};
