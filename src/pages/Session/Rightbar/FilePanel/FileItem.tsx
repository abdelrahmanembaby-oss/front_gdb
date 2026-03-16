import React, { useCallback } from "react";
import { FaEye, FaEyeSlash, FaChevronDown, FaChevronRight } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import {
  addLayer,
  removeLayer,
  selectLayerProgress,
  selectSelectedLayers,
  setIsExpanded,
} from "../../../../redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import type { MapLayer } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { classifyFile, getStem } from "../../../../utils/files";
import { FileItemActions } from "./FileItemActions";
import api from "../../../../axios/Axios";
import { useParams } from "react-router-dom";
import { addToast } from "@heroui/react";
import { LayerType } from "@/constants/layerTypes";

interface FileItemProps {
  file: SessionFile;
  onViewTable: () => void;
  onViewMetadata: () => void;
  onDownload: () => void;
  onRename: () => void;
  onDelete: () => void;
  depth?: number;
}

export const FileItem: React.FC<FileItemProps> = ({
  file,
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
  depth = 0,
}) => {
  const { data: supportedFormats = {} } = useSupportedFormats();
  const classification = classifyFile(file.name, { 
    kind: file.kind, 
    file_format: file.file_format,
    supportedFormats 
  });
  const isTableFile = classification.isTable;
  const isMapFile = classification.isMap;
  const isRasterFile = classification.isRaster;
  const isVectorFile = classification.isVector;

  const selectedLayers = useSelector(selectSelectedLayers);
  const layerProgress = useSelector(selectLayerProgress);
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { zoomToLayer } = useZoomToLayer();
  const { id: sessionId } = useParams<{ id: string }>();
  const layerType: MapLayer["layerType"] = isRasterFile ? LayerType.RASTER : LayerType.VECTOR;

  const isSelected = selectedLayers.some(
    (f) => f.assetId === file.asset_id && f.layerType === layerType
  );

  const getFileTypeIcon = () => {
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
    return classification.label;
  };

  const cancelTask = useCallback(
    async (assetId: string) => {
      const taskId = layerProgress[assetId]?.taskId;
      if (!taskId || !sessionId) return;
      try {
        await api.post(`/tasks/${taskId}/stop`, {}, { params: { session_id: sessionId } });
        addToast({ title: `Cancelled task`, color: "default" });
      } catch (err) {
        addToast({ title: `Failed to cancel task`, color: "danger" });
      }
    },
    [layerProgress, sessionId]
  );

  const toggleSelection = async (file: SessionFile) => {
    const isCurrentlySelected = selectedLayers.some(
      (f) => f.assetId === file.asset_id && f.layerType === layerType
    );
    if (isCurrentlySelected) {
      if (layerProgress[file.asset_id]?.isProcessing) {
        await cancelTask(file.asset_id);
      }
      dispatch(removeLayer({ name: file.name, assetId: file.asset_id, layerType }));
    } else {
      if (layerType === LayerType.RASTER) {
        const queryKey = ["raster", file.asset_id, sessionId];
        const queryState = queryClient.getQueryState(queryKey);
        if (queryState?.status === "error") {
          await queryClient.invalidateQueries({ queryKey });
        }
      } else {
        const queryKey = ["dynamic-vector", file.asset_id, sessionId];
        const queryState = queryClient.getQueryState(queryKey);
        if (queryState?.status === "error") {
          await queryClient.invalidateQueries({ queryKey });
        }
      }
      dispatch(addLayer({ name: file.name, assetId: file.asset_id, layerType }));
      dispatch(setIsExpanded(true));
    }
  };

  const handleZoomToLayer = () => {
    if (!isMapFile) return;
    zoomToLayer({ layerType, assetId: file.asset_id, name: file.name, metadata: file.metadata });
  };

  const isLogical = !!file.metadata?.definition?.is_logical || !!file.metadata?.is_logical;
  const capabilities = file.metadata?.capabilities;
  
  // A file can be mapped if it's a map-friendly format AND (it's physical OR explicitly marked as can_map)
  const canMap = isMapFile && (!isLogical || (capabilities?.can_map ?? true));
  const isAggregate = capabilities?.is_aggregate === true;

  return (
    <li 
      className="bg-gray-50 p-1.5 rounded-md relative"
      style={{ marginLeft: `${depth * 12}px` }}
    >
      {depth > 0 && (
        <div 
          className="absolute -left-2 top-1/2 w-2 h-px bg-gray-300"
          style={{ width: '8px' }}
        />
      )}

      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-1.5 min-w-0">
          {/* Subtle spacer for flat alignment */}
          <div className="w-1" />

          {canMap && (
            <button
              onClick={() => toggleSelection(file)}
              className="flex-shrink-0 cursor-pointer text-gray-500 hover:text-blue-600"
            >
              {isSelected ? <FaEye size={13} /> : <FaEyeSlash size={13} />}
            </button>
          )}

          {!canMap && isLogical && (
            <div className="w-[13px] h-[13px]" /> // Placeholder to maintain alignment
          )}

          <div className="flex-shrink-0 ml-0.5">{getFileTypeIcon()}</div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-xs font-medium text-gray-800 truncate" title={file.name}>
                {getStem(file.name)} {isLogical && "🔗"}
              </span>
              {isAggregate && (
                <span className="px-1 py-0 text-[8px] font-bold bg-blue-100 text-blue-700 rounded-sm uppercase tracking-wider">
                  Summary
                </span>
              )}
            </div>
            <div className="flex items-center text-[10px] text-gray-500 gap-1">
              <span>{isLogical ? "Virtual" : file.size}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-gray-400" />
              <span>{getTypeText()}</span>
            </div>
          </div>
        </div>

        <FileItemActions
          file={file}
          isTableFile={isTableFile}
          canZoom={canMap}
          onViewTable={onViewTable}
          onViewMetadata={onViewMetadata}
          onDownload={onDownload}
          onRename={onRename}
          onDelete={onDelete}
          onZoomToLayer={handleZoomToLayer}
        />
      </div>
    </li>
  );
};
