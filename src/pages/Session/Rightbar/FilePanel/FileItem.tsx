import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FaChevronRight, FaDatabase, FaEye, FaEyeSlash } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { addLayer, removeLayer, selectLayerProgress, setIsExpanded } from "@/redux/slices/mapSlice";
import { type RootState } from "@/redux/store";
import { LayerType } from "@/constants/layerTypes";
import type { SessionFile } from "@/types/session.types";
import type { MapLayer } from "@/types/map.types";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { useParams } from "react-router-dom";
import api from "@/axios/Axios";
import { 
  Tooltip
} from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { classifyFile } from "@/utils/files";
import {
  buildCatalogFileReference,
  CATALOG_FILE_DRAG_MIME,
  getCatalogFileLabel,
  isCatalogFileReferenceable,
  serializeCatalogFileReferencePayload,
} from "@/utils/catalogReferences";
import { queryKeys } from "@/utils/queryKeys";
import { FileItemActions } from "./FileItemActions";
import { AssetStatusBadge } from "./AssetStatusBadge";
import { pollIngestStatus } from "@/services/imageryIngestApi";
import type { FormatConfig } from "@/types/upload.types";

interface FileItemProps {
  file: SessionFile;
  supportedFormats: Record<string, FormatConfig>;
  isSelected: boolean;
  depth?: number;
  childCount?: number;
  isExpandable?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

const FileItemComponent: React.FC<FileItemProps> = ({
  file,
  supportedFormats,
  isSelected,
  depth = 0,
  childCount = 0,
  isExpandable = false,
  isExpanded = false,
  onToggleExpand,
}) => {
  const [isCopied, setIsCopied] = useState(false);
  const processingLikeStatuses = new Set(["processing", "pending_ingest", "scouting"]);
  const classification = useMemo(() => classifyFile(file.name, {
    kind: file.kind,
    file_format: file.file_format,
    supportedFormats,
  }), [file.name, file.kind, file.file_format, supportedFormats]);
  const isMetadataOnly = file.metadata?.processing_capability === "metadata_only";
  const isContainer = file.asset_role === "container" || Boolean(file.metadata?.container_type && !file.container_asset_id);
  const isFileGdbContainer = isContainer && (
    String(file.file_format || "").toLowerCase() === "filegdb" ||
    String(file.metadata?.container_type || "").toLowerCase() === "filegdb"
  );
  const isTableFile = classification.isTable && !isMetadataOnly && !isContainer;
  const isMapFile = classification.isMap && !isMetadataOnly && !isContainer;
  const isRasterFile = classification.isRaster;

  const layerProgress = useSelector(selectLayerProgress);
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { zoomToLayer } = useZoomToLayer();
  const { id: sessionId } = useParams<{ id: string }>();
  const pendingAction = useSelector((state: RootState) =>
    sessionId ? state.catalogUi.sessions[sessionId]?.pendingActions?.[file.asset_id] : null
  );
  const isAssigningCrs = pendingAction === "assign_crs";

  const layerType: MapLayer["layerType"] = isRasterFile ? LayerType.RASTER : LayerType.VECTOR;

  const getFileTypeIcon = () => {
    if (isFileGdbContainer) {
      return (
        <span
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[4px] bg-[#2C798C] shadow-sm"
          title="File Geodatabase"
        >
          <FaDatabase size={13} className="text-white" />
        </span>
      );
    }

    const IconComponent = classification.icon.icon;
    const config = classification.icon;
    return (
      <IconComponent
        size={config.size}
        className={config.className}
        title={config.title}
      />
    );
  };

  const getTypeText = () => {
    if (isContainer) return "Container";
    if (String(file.metadata?.container_type || "").toLowerCase() === "filegdb") {
      const gdbItemType = String(file.metadata?.gdb_item_type || "").toLowerCase();
      const errorCode = String(file.metadata?.processing_error_code || "").toLowerCase();
      if (gdbItemType === "feature_class") return "GDB Feature Class";
      if (gdbItemType === "raster_dataset") return "GDB Raster";
      if (gdbItemType === "attachment_table") return "GDB Attachment Metadata";
      if (gdbItemType === "relationship_class") return "GDB Relationship";
      if (gdbItemType === "annotation") return "GDB Annotation";
      if (gdbItemType === "dimension") return "GDB Dimension";
      if (gdbItemType === "network_dataset") return "GDB Network Metadata";
      if (gdbItemType === "topology") return "GDB Topology Metadata";
      if (gdbItemType === "parcel_fabric") return "GDB Parcel Metadata";
      if (gdbItemType === "utility_network" || gdbItemType === "trace_network") return "GDB Network Metadata";
      if (gdbItemType === "terrain") return "GDB Terrain Metadata";
      if (gdbItemType === "raster_internal_table" || errorCode === "filegdb_internal_raster_table") {
        return "GDB Raster Metadata";
      }
      if (gdbItemType === "system_table" || errorCode === "filegdb_internal_metadata") {
        return "GDB System Metadata";
      }
      if (file.kind === "tabular") return "GDB Table";
    }
    if (isMetadataOnly) return "Metadata";
    return classification.label;
  };

  const getMetadataStatusText = () => {
    if (!isMetadataOnly) return null;
    const status = file.metadata?.processing_status;
    const code = file.metadata?.processing_error_code;
    if (status === "empty" || code === "empty_feature_class") {
      return "Empty feature class";
    }
    if (status === "action_required" || code === "missing_crs") {
      return "Needs CRS before map processing";
    }
    if (status === "failed") {
      return "Conversion failed";
    }
    if (code === "unsupported_geometry_for_map") {
      return "Unsupported map geometry";
    }
    return "Catalog metadata only";
  };

  const cancelTask = useCallback(
    async (assetId: string) => {
      const taskId = layerProgress[assetId]?.taskId;
      if (!taskId || !sessionId) return;
      try {
        await api.post(`/tasks/${taskId}/stop`, {}, { params: { session_id: sessionId } });
      } catch (err) {
        console.error("Failed to cancel task", err);
      }
    },
    [layerProgress, sessionId]
  );

  const toggleSelection = async (file: SessionFile) => {
    if (isSelected) {
      if (layerProgress[file.asset_id]?.isProcessing) {
        await cancelTask(file.asset_id);
      }
      dispatch(removeLayer({ name: file.display_name || file.name, assetId: file.asset_id, layerType }));
    } else {
      if (layerType === LayerType.RASTER) {
        const queryKey = queryKeys.raster(file.asset_id, sessionId!);
        const queryState = queryClient.getQueryState(queryKey);
        if (queryState?.status === "error") {
          await queryClient.invalidateQueries({ queryKey });
        }
      }
      dispatch(addLayer({ name: file.display_name || file.name, assetId: file.asset_id, layerType }));
      dispatch(setIsExpanded(true));
    }
  };

  const handleZoomToLayer = () => {
    if (!isMapFile) return;
    zoomToLayer({ layerType, assetId: file.asset_id, name: file.display_name || file.name, metadata: file.metadata });
  };

  const handleCopyName = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const nameToCopy = file.display_name || file.name;
    navigator.clipboard.writeText(nameToCopy).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    });
  };

  const handleToggleExpand = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onToggleExpand?.();
  };

  const handleDragStart = (event: React.DragEvent<HTMLLIElement>) => {
    const label = getCatalogFileLabel(file);
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(
      CATALOG_FILE_DRAG_MIME,
      serializeCatalogFileReferencePayload(file)
    );
    event.dataTransfer.setData("text/plain", buildCatalogFileReference(label));
  };

  const isActionRequired = file.status === "action_required";
  const isProcessing = processingLikeStatuses.has(file.status || "");
  const isMappable = file.can_map === true;
  const showEyeIcon = isMapFile && !isActionRequired;
  const metadataStatusText = getMetadataStatusText();
  const canDragReference = isCatalogFileReferenceable(file);
  const containerCountSummary = useMemo(() => {
    if (!isContainer) return null;
    const vectors = Number(file.metadata?.container_vector_child_count || file.metadata?.filegdb_feature_class_count || 0);
    const rasters = Number(file.metadata?.container_raster_child_count || file.metadata?.raster_layer_count || 0);
    const tables = Number(file.metadata?.container_table_child_count || file.metadata?.table_layer_count || 0);
    const usable = Number(file.metadata?.container_usable_child_count || 0);
    const metadataOnly = Number(file.metadata?.container_metadata_only_count || 0);
    const actionRequired = Number(file.metadata?.container_action_required_child_count || 0);
    const failed = Number(file.metadata?.container_failed_child_count || 0);
    const parts = [
      vectors > 0 ? `${vectors} vector${vectors === 1 ? "" : "s"}` : null,
      rasters > 0 ? `${rasters} raster${rasters === 1 ? "" : "s"}` : null,
      tables > 0 ? `${tables} table${tables === 1 ? "" : "s"}` : null,
      usable > 0 ? `${usable} usable` : null,
      actionRequired > 0 ? `${actionRequired} need CRS` : null,
      failed > 0 ? `${failed} failed` : null,
      metadataOnly > 0 ? `${metadataOnly} metadata` : null,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [
    childCount,
    file.metadata?.container_action_required_child_count,
    file.metadata?.container_failed_child_count,
    file.metadata?.container_metadata_only_count,
    file.metadata?.container_raster_child_count,
    file.metadata?.container_table_child_count,
    file.metadata?.container_usable_child_count,
    file.metadata?.container_vector_child_count,
    file.metadata?.filegdb_feature_class_count,
    file.metadata?.raster_layer_count,
    file.metadata?.table_layer_count,
    isContainer,
  ]);

  const getMapDisabledReason = () => {
    if (isProcessing) return "Map view will be available once processing is complete.";
    if (file.status === "failed") return "Map view unavailable due to processing failure.";
    if (file.metadata?.processing_error_code === "empty_feature_class") {
      return "This feature class is empty, so there are no features to render.";
    }
    return "Map preview not available for this file.";
  };

  return (
    <li
      draggable={canDragReference}
      onDragStart={canDragReference ? handleDragStart : undefined}
      className={`p-1.5 rounded-md relative border ${canDragReference ? "cursor-grab active:cursor-grabbing" : "cursor-default"} ${depth > 0 ? "bg-white" : ""} ${isActionRequired
          ? "bg-rose-50 border-rose-200"
          : isProcessing
            ? "bg-blue-50 border-blue-200"
            : "bg-gray-50 border-transparent"
        }`}
    >
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-1.5 min-w-0">
          {isExpandable ? (
            <button
              type="button"
              onClick={handleToggleExpand}
              className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded transition-colors ${
                isExpanded
                  ? "bg-[#2C798C]/10 text-[#2C798C]"
                  : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"
              }`}
              aria-label={isExpanded ? "Collapse container layers" : "Expand container layers"}
              aria-expanded={isExpanded}
            >
              <FaChevronRight
                size={10}
                className={`transition-transform duration-150 ${isExpanded ? "rotate-90" : "rotate-0"}`}
              />
            </button>
          ) : (
            <div className="w-1" />
          )}

          {showEyeIcon && (
            <Tooltip
              content={getMapDisabledReason()}
              isDisabled={isMappable}
              size="sm"
              delay={500}
            >
              <button
                onClick={() => isMappable && toggleSelection(file)}
                disabled={!isMappable}
                className={`flex-shrink-0 transition-all ${isMappable
                    ? "cursor-pointer text-gray-500 hover:text-blue-600"
                    : "cursor-not-allowed text-gray-300 opacity-40 grayscale"
                  }`}
              >
                {isSelected ? <FaEye size={13} /> : <FaEyeSlash size={13} />}
              </button>
            </Tooltip>
          )}

          <div className="flex-shrink-0 ml-0.5">{getFileTypeIcon()}</div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <div
                className="relative cursor-default min-w-0 overflow-hidden"
                onContextMenu={handleCopyName}
              >
                <span
                  className={`text-xs font-medium truncate block transition-colors ${isCopied ? "text-green-600" : "text-gray-800"}`}
                  title={isCopied ? "Copied!" : "Right-click to copy name"}
                >
                  {isCopied ? "Copied!" : (file.display_name || file.name)}
                </span>
              </div>
              <AssetStatusBadge file={file} />
            </div>
            <div className="flex items-center text-[10px] text-gray-500 gap-1">
              <span>{file.size}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-gray-400" />
              <span>{getTypeText()}</span>
              {childCount > 0 && (
                <>
                  <span className="w-0.5 h-0.5 rounded-full bg-gray-400" />
                  <span>{childCount} layer{childCount === 1 ? "" : "s"}</span>
                </>
              )}
            </div>
            {containerCountSummary && (
              <div className="mt-0.5 max-w-[220px] truncate text-[10px] leading-relaxed text-gray-500">
                {containerCountSummary}
              </div>
            )}
            {isProcessing && (
              (() => {
                if (isAssigningCrs) {
                  return <div className="mt-1 text-[10px] leading-relaxed text-blue-700">Assigning coordinate system...</div>;
                }
                if (file.status === "pending_ingest") {
                  // Show live ingest progress bar — falls back to generic text if not imagery ingest
                  return <IngestProgressBar assetId={file.asset_id} />;
                }
                return (
                  <div className="mt-1 text-[10px] leading-relaxed text-blue-700">
                    {file.status === "scouting" ? "Reading metadata..." : "Processing..."}
                  </div>
                );
              })()
            )}
            {metadataStatusText && !isProcessing && (
              <div className="mt-1 text-[10px] leading-relaxed text-gray-500">
                {metadataStatusText}
              </div>
            )}
          </div>
        </div>

        <FileItemActions
          file={file}
          isTableFile={isTableFile && !isActionRequired}
          canZoom={isMappable}
          onZoomToLayer={handleZoomToLayer}
        />
      </div>
    </li>
  );
};

const areFileItemPropsEqual = (prev: FileItemProps, next: FileItemProps) => {
  return (
    prev.file === next.file &&
    prev.supportedFormats === next.supportedFormats &&
    prev.isSelected === next.isSelected &&
    prev.depth === next.depth &&
    prev.childCount === next.childCount &&
    prev.isExpandable === next.isExpandable &&
    prev.isExpanded === next.isExpanded
  );
};

export const FileItem = React.memo(FileItemComponent, areFileItemPropsEqual);

FileItem.displayName = "FileItem";

/**
 * Mini progress bar component for imagery ingest tracking.
 * Polls the backend every 3s and shows live status + progress.
 */
function IngestProgressBar({ assetId }: { assetId: string }) {
  const [progress, setProgress] = useState(5);
  const [statusText, setStatusText] = useState("Starting...");
  const [isDone, setIsDone] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const [isNotImagery, setIsNotImagery] = useState(false);  // 404 = not an imagery asset

  useEffect(() => {
    if (isDone || isFailed || isNotImagery) return;

    const poll = async () => {
      try {
        const result = await pollIngestStatus(assetId);
        setProgress(result.progress);
        setStatusText(result.ingest_status);
        if (result.progress >= 100) {
          if (result.asset_status === "failed") {
            setIsFailed(true);
          } else {
            setIsDone(true);
          }
        }
      } catch (err: any) {
        if (err?.response?.status === 404) {
          setIsNotImagery(true);  // not an imagery ingest — show generic text
        }
        // ignore other polling errors (network glitch etc.)
      }
    };

    poll();
    const interval = setInterval(poll, 3000);
    return () => clearInterval(interval);
  }, [assetId, isDone, isFailed, isNotImagery]);

  // Fallback for non-imagery assets
  if (isNotImagery) {
    return <div className="mt-1 text-[10px] leading-relaxed text-blue-700">Verifying upload...</div>;
  }

  const barColor = isFailed ? "bg-red-500" : isDone ? "bg-green-500" : "bg-blue-500";
  const textColor = isFailed ? "text-red-600" : isDone ? "text-green-600" : "text-blue-700";

  return (
    <div className="mt-1.5 w-full">
      <div className={`text-[10px] leading-relaxed ${textColor} mb-0.5 truncate`}>
        {statusText}
      </div>
      <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ease-in-out ${barColor}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
