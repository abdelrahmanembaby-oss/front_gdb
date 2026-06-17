import React, { useMemo, useState } from "react";
import { FaChevronDown, FaChevronRight, FaDatabase, FaFolder } from "react-icons/fa";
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
  searchQuery?: string;
}

const isSystemMetadataChild = (file: SessionFile) => {
  const meta = file.metadata || {};
  const sourceName = String(meta.source_layer_name || file.display_name || file.name || "").toUpperCase();
  return (
    meta.gdb_item_type === "system_table" ||
    meta.gdb_item_type === "raster_internal_table" ||
    meta.processing_error_code === "filegdb_internal_metadata" ||
    meta.processing_error_code === "filegdb_internal_raster_table" ||
    (meta.processing_capability === "metadata_only" && sourceName.startsWith("GDB_"))
  );
};

const isContainerFile = (file: SessionFile) => {
  return file.asset_role === "container" || Boolean(file.metadata?.container_type && !file.container_asset_id);
};

const getSourceGroupPath = (file: SessionFile) => {
  const rawPath = String(file.metadata?.source_group_path || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  return rawPath && rawPath !== "." ? rawPath : "";
};

const groupDataChildrenByPath = (children: SessionFile[]) => {
  const directChildren: SessionFile[] = [];
  const groupsByPath = new Map<string, SessionFile[]>();

  children.forEach((child) => {
    const groupPath = getSourceGroupPath(child);
    if (!groupPath) {
      directChildren.push(child);
      return;
    }
    const groupChildren = groupsByPath.get(groupPath) || [];
    groupChildren.push(child);
    groupsByPath.set(groupPath, groupChildren);
  });

  return {
    directChildren,
    groups: Array.from(groupsByPath.entries())
      .map(([path, groupChildren]) => ({
        path,
        name: path.split("/").filter(Boolean).pop() || path,
        children: groupChildren.sort((a, b) =>
          (a.display_name || a.name).localeCompare(b.display_name || b.name)
        ),
      }))
      .sort((a, b) => a.path.localeCompare(b.path)),
  };
};

export const FileList: React.FC<FileListProps> = ({
  files,
  mapConfigs,
  supportedFormats,
  selectedLayerKeys,
  searchQuery = "",
}) => {
  const [expandedContainers, setExpandedContainers] = useState<Set<string>>(new Set());
  const [expandedSystemMetadata, setExpandedSystemMetadata] = useState<Set<string>>(new Set());

  const sortedItems = useMemo(() => {
    const containersById = new Map(
      files
        .filter(isContainerFile)
        .map((file) => [file.asset_id, file])
    );
    const childrenByContainer = new Map<string, SessionFile[]>();
    files.forEach((file) => {
      if (!file.container_asset_id || !containersById.has(file.container_asset_id)) return;
      const children = childrenByContainer.get(file.container_asset_id) || [];
      children.push(file);
      childrenByContainer.set(file.container_asset_id, children);
    });

    const topLevelFiles = files.filter((file) => {
      return !file.container_asset_id || !containersById.has(file.container_asset_id);
    });

    const items = [
      ...topLevelFiles.map((f) => ({
        type: "file" as const,
        data: f,
        children: (childrenByContainer.get(f.asset_id) || []).sort((a, b) =>
          (a.display_name || a.name).localeCompare(b.display_name || b.name)
        ),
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
        const children = item.children || [];
        const systemMetadataChildren = children.filter(isSystemMetadataChild);
        const dataChildren = children.filter((child) => !isSystemMetadataChild(child));
        const groupedDataChildren = groupDataChildrenByPath(dataChildren);
        const canExpandContainer = isContainerFile(file) && children.length > 0;
        const isContainerOpen = canExpandContainer && (expandedContainers.has(file.asset_id) || Boolean(searchQuery.trim()));
        const isSystemMetadataOpen = expandedSystemMetadata.has(file.asset_id);
        return (
          <React.Fragment key={file.asset_id}>
            <FileItem
              file={file}
              supportedFormats={supportedFormats}
              isSelected={selectedLayerKeys.has(file.asset_id)}
              childCount={dataChildren.length}
              isExpandable={canExpandContainer}
              isExpanded={isContainerOpen}
              onToggleExpand={() => {
                setExpandedContainers((current) => {
                  const next = new Set(current);
                  if (next.has(file.asset_id)) {
                    next.delete(file.asset_id);
                  } else {
                    next.add(file.asset_id);
                  }
                  return next;
                });
              }}
            />
            {isContainerOpen && dataChildren.length > 0 && (
              <ul className="ml-4 mt-1.5 space-y-1.5 border-l border-gray-200 pl-2">
                {groupedDataChildren.directChildren.map((child) => (
                  <FileItem
                    key={child.asset_id}
                    file={child}
                    supportedFormats={supportedFormats}
                    isSelected={selectedLayerKeys.has(child.asset_id)}
                    depth={1}
                  />
                ))}
                {groupedDataChildren.groups.map((group) => (
                  <li key={`${file.asset_id}-${group.path}`} className="space-y-1.5">
                    <div className="flex items-center gap-1.5 rounded-md bg-gray-50 px-1.5 py-1 text-[10px] font-medium text-gray-600">
                      <FaFolder size={11} className="flex-shrink-0 text-[#2C798C]" />
                      <span className="truncate" title={group.path}>{group.name}</span>
                      <span className="ml-auto flex-shrink-0 text-gray-400">{group.children.length}</span>
                    </div>
                    <ul className="space-y-1.5 pl-2">
                      {group.children.map((child) => (
                        <FileItem
                          key={child.asset_id}
                          file={child}
                          supportedFormats={supportedFormats}
                          isSelected={selectedLayerKeys.has(child.asset_id)}
                          depth={2}
                        />
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
            {isContainerOpen && systemMetadataChildren.length > 0 && (
              <div className="ml-4 mt-1.5 border-l border-gray-200 pl-2">
                <button
                  type="button"
                  onClick={() => {
                    setExpandedSystemMetadata((current) => {
                      const next = new Set(current);
                      if (next.has(file.asset_id)) {
                        next.delete(file.asset_id);
                      } else {
                        next.add(file.asset_id);
                      }
                      return next;
                    });
                  }}
                  className="flex w-full items-center gap-1.5 rounded-md bg-gray-50 px-1.5 py-1 text-left text-[10px] font-medium text-gray-600 hover:bg-gray-100"
                  aria-expanded={isSystemMetadataOpen}
                >
                  {isSystemMetadataOpen ? <FaChevronDown size={10} /> : <FaChevronRight size={10} />}
                  <FaDatabase size={11} className="text-gray-400" />
                  <span className="truncate">System Metadata</span>
                  <span className="ml-auto flex-shrink-0 text-gray-400">
                    {systemMetadataChildren.length}
                  </span>
                </button>
                {isSystemMetadataOpen && (
                  <ul className="mt-1.5 space-y-1.5">
                    {systemMetadataChildren.map((child) => (
                      <FileItem
                        key={child.asset_id}
                        file={child}
                        supportedFormats={supportedFormats}
                        isSelected={selectedLayerKeys.has(child.asset_id)}
                        depth={2}
                      />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </React.Fragment>
        );
      })}
    </ul>
  );
};
