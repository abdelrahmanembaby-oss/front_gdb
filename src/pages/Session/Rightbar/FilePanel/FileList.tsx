import { Skeleton } from "@heroui/react";
import React, { useMemo, useState } from "react";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { classifyFile } from "../../../../utils/files";
import { buildFileTree, type FileTreeNode } from "../../../../utils/tree";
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
  // 🔹 Tree Expansion State
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

  const toggleNode = (assetId: string) => {
    setExpandedNodes(prev => {
      const next = new Set(prev);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  };

  const fileTree = useMemo(() => buildFileTree(files), [files]);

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

  const renderTree = (nodes: FileTreeNode[]) => {
    return nodes.flatMap((node) => {
      const isGdb = classifyFile(node.name, { kind: node.kind, file_format: node.file_format }).isGdb;
      const hasChildren = node.children.length > 0;
      const isExpanded = expandedNodes.has(node.asset_id) || searchQuery.trim() !== "";

      const elements = [];

      // 1. Render the Node itself
      if (isGdb) {
        elements.push(
          <GdbFileItem
            key={node.asset_id}
            file={node}
            onViewTable={onViewTable}
            onDownload={onDownload}
            onDelete={onDelete}
            onExportLayer={onExportGdbLayer}
            exportProgress={exportProgress}
            onCancelExport={onCancelExport}
          />
        );
      } else {
        elements.push(
          <FileItem
            key={node.asset_id}
            file={node}
            onViewTable={() => onViewTable(node)}
            onDownload={() => onDownload(node)}
            onDelete={() => onDelete(node)}
            depth={node.depth}
            hasChildren={hasChildren}
            isExpanded={isExpanded}
            onToggleExpand={() => toggleNode(node.asset_id)}
          />
        );
      }

      // 2. Recursively render children if expanded
      if (hasChildren && isExpanded) {
        elements.push(...renderTree(node.children));
      }

      return elements;
    });
  };

  return (
    <ul className="space-y-1.5">
      {renderTree(fileTree)}
      {mapConfigs.map((mapConfig) => (
        <MapConfigItem
          key={`map-${mapConfig.id}`}
          mapConfig={mapConfig}
        />
      ))}
    </ul>
  );
};
