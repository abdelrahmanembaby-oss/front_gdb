import React from "react";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { FileList } from "./FileList";

interface FileSectionProps {
  title: string;
  files: SessionFile[];
  mapConfigs?: MapConfig[];
  isLoading: boolean;
  onViewTable: (file: SessionFile) => void;
  onDownload: (file: SessionFile) => void;
  onDelete: (file: SessionFile) => void;
}

export const FileSection: React.FC<FileSectionProps> = ({
  title,
  files,
  mapConfigs = [],
  isLoading,
  onViewTable,
  onDownload,
  onDelete,
}) => {
  return (
    <div className="mb-6">
      <h3 className="text-sm font-semibold text-gray-700 mb-2">{title}</h3>
      <FileList
        files={files}
        mapConfigs={mapConfigs}
        isLoading={isLoading}
        onViewTable={onViewTable}
        onDownload={onDownload}
        onDelete={onDelete}
      />
    </div>
  );
};

