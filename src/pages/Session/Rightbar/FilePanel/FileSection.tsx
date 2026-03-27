import React from "react";
import type { SessionFile } from "../../../../types/session.types";
import type { MapConfig } from "@/types/map.types";
import { FileList } from "./FileList";
import { Skeleton } from "@heroui/react";

interface FileSectionProps {
  title: string;
  files: SessionFile[];
  mapConfigs: MapConfig[];
  isLoading: boolean;
  searchQuery: string;
  supportedFormats: Record<string, string[]>;
  selectedLayerKeys: Set<string>;
  onViewTable: (file: SessionFile) => void;
  onViewMetadata: (file: SessionFile) => void;
  onDownload: (file: SessionFile) => void;
  onRename: (file: SessionFile) => void;
  onDelete: (file: SessionFile) => void;
  onAssignCrs: (file: SessionFile) => void;
}

export const FileSection: React.FC<FileSectionProps> = ({
  title,
  files,
  mapConfigs,
  isLoading,
  searchQuery,
  supportedFormats,
  selectedLayerKeys,
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
  onAssignCrs,
}) => {
  if (isLoading) {
    return (
      <div className="space-y-4 pt-2">
        <div className="space-y-2">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="bg-gray-50 p-1.5 rounded-md">
              <div className="flex justify-between items-center">
                <div className="flex items-center space-x-1.5 min-w-0">
                  <div className="w-1" />
                  <Skeleton className="h-3.5 w-3.5 rounded-sm" />
                  <Skeleton className="h-4 w-4 rounded-sm" />
                  <div className="flex flex-col min-w-0 gap-1">
                    <Skeleton className="h-3 w-32 rounded-md" />
                    <Skeleton className="h-2.5 w-20 rounded-md" />
                  </div>
                </div>
                <Skeleton className="h-6 w-6 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (files.length === 0 && mapConfigs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
        <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3">
          <span className="text-gray-300">🔍</span>
        </div>
        <p className="text-sm font-medium text-gray-500">
          {searchQuery ? "No matches found" : "No files available"}
        </p>
        <p className="text-[10px] text-gray-400 mt-1 max-w-[180px]">
          {searchQuery ? "Try adjusting your search or filters" : "Upload data to start analyzing"}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 pt-2">
      {title && (
        <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-tight mb-2 px-1">
          {title}
        </h3>
      )}
      <FileList
        files={files}
        mapConfigs={mapConfigs}
        supportedFormats={supportedFormats}
        selectedLayerKeys={selectedLayerKeys}
        onViewTable={onViewTable}
        onViewMetadata={onViewMetadata}
        onDownload={onDownload}
        onRename={onRename}
        onDelete={onDelete}
        onAssignCrs={onAssignCrs}
      />
    </div>
  );
};
