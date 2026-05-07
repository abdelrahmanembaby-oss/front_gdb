import React, { useMemo } from "react";
import type { SessionFile } from "../../../../types/session.types";
import { FileItem } from "./FileItem";
import type { MapConfig } from "../../../../types/map.types";
import { MapConfigItem } from "./MapConfigItem";
import type { FormatConfig } from "@/types/upload.types";

interface FileListProps {
  files: SessionFile[];
  mapConfigs: MapConfig[];
  supportedFormats: Record<string, FormatConfig>;
  selectedLayerKeys: Set<string>;
}

export const FileList: React.FC<FileListProps> = ({
  files,
  mapConfigs,
  supportedFormats,
  selectedLayerKeys,
}) => {
  // 🚀 Merge and sort everything together for a uniform catalog
  const sortedItems = useMemo(() => {
    const items = [
      ...files.map((f) => ({
        type: "file" as const,
        data: f,
        sortDate: f.created_at ? new Date(f.created_at).getTime() : 0,
      })),
      ...mapConfigs.map((m) => ({
        type: "map" as const,
        data: m,
        sortDate: m.created_at ? new Date(m.created_at).getTime() : 0,
      })),
    ];

    // Latest first (descending by sortDate)
    return items.sort((a, b) => b.sortDate - a.sortDate);
  }, [files, mapConfigs]);

  return (
    <ul className="space-y-2">
      {sortedItems.map((item) => {
        if (item.type === "map") {
          const config = item.data as MapConfig;
          return (
            <MapConfigItem
              key={config.id}
              mapConfig={config}
            />
          );
        }

        const file = item.data as SessionFile;
        return (
          <FileItem
            key={file.asset_id}
            file={file}
            supportedFormats={supportedFormats}
            isSelected={selectedLayerKeys.has(file.asset_id)}
          />
        );
      })}
    </ul>
  );
};
