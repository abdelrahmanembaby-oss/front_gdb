import React, { useCallback, useMemo } from "react";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { addLayer, removeLayer, selectLayerProgress, setIsExpanded } from "@/redux/slices/mapSlice";
import { type RootState } from "@/redux/store";
import { LayerType } from "@/constants/layerTypes";
import type { SessionFile } from "@/types/session.types";
import type { MapLayer } from "@/types/map.types";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { useParams } from "react-router-dom";
import api from "@/axios/Axios";
import { addToast, Tooltip } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { classifyFile, getStem } from "@/utils/files";
import { queryKeys } from "@/utils/queryKeys";
import { FileItemActions } from "./FileItemActions";
import { AssetStatusBadge } from "./AssetStatusBadge";

interface FileItemProps {
  file: SessionFile;
  supportedFormats: string[];
  isSelected: boolean;
  onViewTable: () => void;
  onViewMetadata: () => void;
  onDownload: () => void;
  onRename: () => void;
  onDelete: () => void;
  onAssignCrs: () => void;
}

const FileItemComponent: React.FC<FileItemProps> = ({
  file,
  supportedFormats,
  isSelected,
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
  onAssignCrs,
}) => {
  const processingLikeStatuses = new Set(["processing", "pending_ingest", "scouting"]);
  const classification = useMemo(() => classifyFile(file.name, {
    kind: file.kind,
    file_format: file.file_format,
    supportedFormats,
  }), [file.name, file.kind, file.file_format, supportedFormats]);
  const isTableFile = classification.isTable;
  const isMapFile = classification.isMap;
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
    if (isSelected) {
      if (layerProgress[file.asset_id]?.isProcessing) {
        await cancelTask(file.asset_id);
      }
      dispatch(removeLayer({ name: file.name, assetId: file.asset_id, layerType }));
    } else {
      if (layerType === LayerType.RASTER) {
        const queryKey = queryKeys.raster(file.asset_id, sessionId!);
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

  const isLogical = !!file.is_logical;
  const isActionRequired = file.status === "action_required";
  const isProcessing = processingLikeStatuses.has(file.status || "");
  const isMappable = file.can_map === true;
  const showEyeIcon = isMapFile && !isActionRequired;

  const getMapDisabledReason = () => {
    if (isProcessing) return "Map view will be available once processing is complete.";
    if (file.status === "failed") return "Map view unavailable due to processing failure.";
    return "Map preview not available for this file.";
  };

  return (
    <li 
      className={`p-1.5 rounded-md relative border ${
        isActionRequired
          ? "bg-rose-50 border-rose-200"
          : isProcessing
            ? "bg-blue-50 border-blue-200"
          : "bg-gray-50 border-transparent"
      }`}
    >
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-1.5 min-w-0">
          <div className="w-1" />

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
                className={`flex-shrink-0 transition-all ${
                  isMappable 
                    ? "cursor-pointer text-gray-500 hover:text-blue-600" 
                    : "cursor-not-allowed text-gray-300 opacity-40 grayscale"
                }`}
              >
                {isSelected ? <FaEye size={13} /> : <FaEyeSlash size={13} />}
              </button>
            </Tooltip>
          )}

          {!showEyeIcon && isLogical && (
            <div className="w-[13px] h-[13px]" /> // Placeholder to maintain alignment
          )}

          <div className="flex-shrink-0 ml-0.5">{getFileTypeIcon()}</div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-xs font-medium text-gray-800 truncate" title={file.name}>
                {getStem(file.name)} {isLogical && file.kind === 'raster' && "🔗"}
              </span>
              <AssetStatusBadge file={file} />
            </div>
            <div className="flex items-center text-[10px] text-gray-500 gap-1">
              <span>{isLogical ? "Virtual" : file.size}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-gray-400" />
              <span>{getTypeText()}</span>
            </div>
            {isProcessing && (
              <div className="mt-1 text-[10px] leading-relaxed text-blue-700">
                {isAssigningCrs
                  ? "Assigning coordinate system..."
                  : file.status === "pending_ingest"
                    ? "Verifying upload..."
                    : file.status === "scouting"
                      ? "Reading metadata..."
                      : "Processing..."}
              </div>
            )}
          </div>
        </div>

        <FileItemActions
          file={file}
          isTableFile={isTableFile && !isActionRequired}
          canZoom={isMappable}
          onViewTable={onViewTable}
          onViewMetadata={onViewMetadata}
          onDownload={onDownload}
          onRename={onRename}
          onDelete={onDelete}
          onAssignCrs={onAssignCrs}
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
    prev.isSelected === next.isSelected
  );
};

export const FileItem = React.memo(FileItemComponent, areFileItemPropsEqual);

FileItem.displayName = "FileItem";
