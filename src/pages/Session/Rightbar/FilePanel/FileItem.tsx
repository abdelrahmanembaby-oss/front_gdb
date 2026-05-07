import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { 
  Tooltip
} from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { classifyFile } from "@/utils/files";
import { queryKeys } from "@/utils/queryKeys";
import { FileItemActions } from "./FileItemActions";
import { AssetStatusBadge } from "./AssetStatusBadge";
import { pollIngestStatus } from "@/services/imageryIngestApi";
import type { FormatConfig } from "@/types/upload.types";

interface FileItemProps {
  file: SessionFile;
  supportedFormats: Record<string, FormatConfig>;
  isSelected: boolean;
}

const FileItemComponent: React.FC<FileItemProps> = ({
  file,
  supportedFormats,
  isSelected,
}) => {
  const [isCopied, setIsCopied] = useState(false);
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
      className={`p-1.5 rounded-md relative border ${isActionRequired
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
            </div>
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
    prev.isSelected === next.isSelected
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
