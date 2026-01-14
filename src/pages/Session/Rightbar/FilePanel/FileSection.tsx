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
  onDownload: (file: SessionFile) => void;
  onDelete: (file: SessionFile) => void;
  onExportGdbLayer?: (gdbPath: string, layer: string, format: string) => void;
  exportProgress?: Record<string, { status: string; progress: number | null; format?: string; taskId?: number }>;
  onCancelExport?: (gdbPath: string, layer: string) => void;
}

export const FileSection: React.FC<FileSectionProps> = ({
  title,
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
  return (
    <div>
      {title && <h3 className="text-sm font-semibold text-gray-700 mb-2">{title}</h3>}
      <FileList
        files={files}
        mapConfigs={mapConfigs}
        isLoading={isLoading}
        searchQuery={searchQuery}
        onViewTable={onViewTable}
        onDownload={onDownload}
        onDelete={onDelete}
        onExportGdbLayer={onExportGdbLayer}
        exportProgress={exportProgress}
        onCancelExport={onCancelExport}
      />
    </div>
  );
};
