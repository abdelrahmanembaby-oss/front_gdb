import React, { useCallback } from "react";
import { FaEye, FaEyeSlash } from "react-icons/fa";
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
import { useTileServerPrecheck } from "@/hooks/useTileServerPrecheck";
import type { MapLayer } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import {
  FILE_TYPE_ICONS,
  MAP_FILE_EXTS,
  RASTER_FILE_EXTS,
  TABLE_FILE_EXTS,
  VECTOR_FILE_EXTS,
} from "../../../../utils/data";
import { getBasename } from "../../../../utils/files";
import { FileItemActions } from "./FileItemActions";
import api from "../../../../axios/Axios";
import { useParams } from "react-router-dom";
import { addToast } from "@heroui/react";
interface FileItemProps {
  file: SessionFile;
  onViewTable: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

export const FileItem: React.FC<FileItemProps> = ({
  file,
  onViewTable,
  onDownload,
  onDelete,
}) => {
  const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
  const isTableFile = TABLE_FILE_EXTS.includes(ext);
  const isMapFile = MAP_FILE_EXTS.includes(ext);
  const isRasterFile = RASTER_FILE_EXTS.some((e) =>
    file.name.toLowerCase().endsWith(e)
  );
  const isVectorFile = VECTOR_FILE_EXTS.some((e) =>
    file.name.toLowerCase().endsWith(e)
  );

  const selectedLayers = useSelector(selectSelectedLayers);
  const layerProgress = useSelector(selectLayerProgress);
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { zoomToLayer } = useZoomToLayer();
  const { id: sessionId } = useParams<{ id: string }>();
  const checkTileServer = useTileServerPrecheck();
  const layerType: MapLayer["layerType"] = isRasterFile ? "raster" : "vector";

  const isSelected = selectedLayers.some(
    (f) => f.name === file.name && f.layerType === layerType
  );

  // Determine which icon to show (from original version)
  const getFileTypeIcon = () => {
    let fileType: keyof typeof FILE_TYPE_ICONS = "DEFAULT";
    if (isRasterFile) {
      fileType = "RASTER";
    } else if (isVectorFile) {
      fileType = "VECTOR";
    }
    const IconComponent = FILE_TYPE_ICONS[fileType].icon;
    const config = FILE_TYPE_ICONS[fileType];
    return (
      <IconComponent
        size={config.size}
        className={config.className}
        title={config.title}
      />
    );
  };

  // Get type text for display (keeping from new version)
  const getTypeText = () => {
    if (isRasterFile) return "Raster";
    if (isVectorFile) return "Vector";
    if (isTableFile) return "Table";
    return "File";
  };

  const cancelRasterTask = useCallback(
    async (filename: string) => {
      const taskId = layerProgress[filename]?.taskId;
      if (!taskId || !sessionId) return;
      try {
        await api.post(`/tasks/${taskId}/stop`, {}, { params: { session_id: sessionId } });
        addToast({
          title: `Cancelled ${getBasename(filename)}`,
          color: "default",
        });
      } catch (err) {
        addToast({
          title: `Failed to cancel ${getBasename(filename)}`,
          color: "danger",
        });
      }
    },
    [layerProgress, sessionId]
  );

  const toggleSelection = async (file: SessionFile) => {
    const isCurrentlySelected = selectedLayers.some(
      (f) => f.name === file.name && f.layerType === layerType
    );
    if (isCurrentlySelected) {
      if (layerType === "raster" && layerProgress[file.name]?.isProcessing) {
        await cancelRasterTask(file.name);
      }
      dispatch(removeLayer({ name: file.name, layerType }));
    } else {
      const ok = await checkTileServer();
      if (!ok) return;
      if (layerType === "raster") {
        const queryKey = ["raster", file.name, sessionId];
        const queryState = queryClient.getQueryState(queryKey);
        if (queryState?.status === "error") {
          await queryClient.invalidateQueries({ queryKey });
        }
      } else {
        const queryKey = ["vector", file.name, sessionId];
        const queryState = queryClient.getQueryState(queryKey);
        if (queryState?.status === "error") {
          await queryClient.invalidateQueries({ queryKey });
        }
      }
      dispatch(addLayer({ name: file.name, layerType }));
      dispatch(setIsExpanded(true));
    }
  };

  const handleZoomToLayer = () => {
    if (!isMapFile) return;
    zoomToLayer({ layerType, name: file.name });
  };

  return (
    <li className="bg-gray-50 p-1.5 rounded-md">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-1.5 min-w-0">
          {isMapFile && (
            <button
              onClick={() => toggleSelection(file)}
              className="flex-shrink-0 cursor-pointer text-gray-500 hover:text-blue-600"
            >
              {isSelected ? <FaEye size={13} /> : <FaEyeSlash size={13} />}
            </button>
          )}

          <div className="flex-shrink-0">{getFileTypeIcon()}</div>

          <div className="flex flex-col min-w-0">
            <span className="text-xs font-medium text-gray-800 truncate" title={file.name}>
              {getBasename(file.name)}
            </span>
            <div className="flex items-center text-[10px] text-gray-500 gap-1">
              <span>{file.size}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-gray-400" />
              <span>{getTypeText()}</span>
            </div>
          </div>
        </div>

        <FileItemActions
          file={file}
          isTableFile={isTableFile}
          canZoom={isMapFile}
          onViewTable={onViewTable}
          onDownload={onDownload}
          onDelete={onDelete}
          onZoomToLayer={handleZoomToLayer}
        />
      </div>
    </li>
  );
};
