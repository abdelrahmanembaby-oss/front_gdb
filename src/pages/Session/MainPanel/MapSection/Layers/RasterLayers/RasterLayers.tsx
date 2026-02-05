import api from "@/axios/Axios";
import { useRasterTileAccess, type RasterAccess } from "@/hooks/useRasterTileAccess";
import { useTileServerUnavailable } from "@/hooks/useTileServerUnavailable";
import { useSSE } from "@/hooks/useSSE";
import {
  removeLayer,
  removeLayerProgress,
  selectIsExpanded,
  selectLayerProgress,
  selectSelectedLayers,
  updateLayerProgress,
} from "@/redux/slices/mapSlice";
import { getBasename } from "@/utils/files";
import { addToast } from "@heroui/react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { TaskStatus } from "@/constants/taskStatus";
import { LayerType } from "@/constants/layerTypes";
import { SSEEventType } from "@/constants/sseEvents";
import { getTaskMetadata, getTaskProgress } from "@/utils/taskUtils";
import RasterLayer from "./RasterLayer";

type RasterData = RasterAccess;

const RasterLayers = React.memo(() => {
  const dispatch = useDispatch();
  const selectedLayers = useSelector(selectSelectedLayers);
  const isExpanded = useSelector(selectIsExpanded);
  const layerProgress = useSelector(selectLayerProgress);
  const rasterLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === LayerType.RASTER),
    [selectedLayers]
  );
  const { id: sessionId } = useParams<{ id: string }>();
  const { subscribe } = useSSE();
  const queryClient = useQueryClient();
  const handleTileServerUnavailable = useTileServerUnavailable();
  const lastProgressRef = useRef<Record<string, number>>({});
  const lastDispatchAtRef = useRef<Record<string, number>>({});

  const shouldDispatchProgress = useCallback((key: string, next: number) => {
    const now = Date.now();
    const lastProgress = lastProgressRef.current[key] ?? -1;
    const lastDispatchAt = lastDispatchAtRef.current[key] ?? 0;
    if (next < lastProgress) return false;
    if (next >= 100) return true;
    if (next - lastProgress < 2 && now - lastDispatchAt < 400) return false;
    lastProgressRef.current[key] = next;
    lastDispatchAtRef.current[key] = now;
    return true;
  }, []);

  const { fetchRasterAccess, scheduleRasterRefresh } =
    useRasterTileAccess(sessionId);

  // SSE progress handler for COG
  const handleSSEMessage = useCallback(
    async (msg: any) => {
      if (msg.type !== SSEEventType.TASK_STATE) return;

      const task = msg.data;
      const assetId = getTaskMetadata(task, "asset_id");
      const filename = getTaskMetadata(task, "filename");
      if (!assetId) return;

      const isSelected = selectedLayers.some(
        (layer) => layer.layerType === LayerType.RASTER && layer.assetId === assetId
      );
      
      const progress = getTaskProgress(task);

      if (task.name === "preprocess_asset") {
        switch (task.status) {
          case TaskStatus.PROGRESS:
            if (!isSelected) return;
            if (!shouldDispatchProgress(assetId, progress)) return;
            dispatch(
              updateLayerProgress({
                assetId,
                progress: {
                  isProcessing: true,
                  progress: progress,
                  message: `Converting ${getBasename(filename || assetId)}`,
                  taskId: task.task_id,
                },
              })
            );
            break;
          case TaskStatus.SUCCESS:
            lastProgressRef.current[assetId] = 100;
            lastDispatchAtRef.current[assetId] = Date.now();
            dispatch(
              updateLayerProgress({
                assetId,
                progress: {
                  isProcessing: false,
                  progress: 100,
                  message: "Ready",
                },
              })
            );

            // 🔹 Only fetch access if the user actually has this layer selected.
            // This prevents race conditions and 409 errors for background-only tasks.
            if (!isSelected) {
              logger.debug(`[RasterLayers] Task success for ${assetId}, but layer not selected. Skipping access fetch.`);
              setTimeout(() => {
                dispatch(removeLayerProgress(assetId));
              }, 2000);
              return;
            }

            try {
              const access = await fetchRasterAccess(assetId, {
                throwOnError: true,
              });
              if (!access) {
                throw new Error("Missing raster access");
              }
            } catch (err) {
              if (handleTileServerUnavailable(err)) {
                return;
              } else {
                addToast({
                  title: `Failed to authorize ${filename || assetId}`,
                  color: "danger",
                });
              }
            }

            queryClient.invalidateQueries({ queryKey: ["storageUsage"] });

            setTimeout(() => {
              dispatch(removeLayerProgress(assetId));
            }, 2000);
            break;
          case TaskStatus.FAILURE:
            lastProgressRef.current[assetId] = -1;
            lastDispatchAtRef.current[assetId] = Date.now();
            addToast({
              title: `Failed to display ${filename || assetId}`,
              color: "danger",
            });
            dispatch(
              updateLayerProgress({
                assetId,
                progress: {
                  isProcessing: false,
                  progress: null,
                  message: `Failed: ${getBasename(filename || assetId)}`,
                },
              })
            );
            dispatch(removeLayerProgress(assetId));
            dispatch(removeLayer({ name: filename || "Raster", assetId, layerType: LayerType.RASTER }));
            break;
          case TaskStatus.REVOKED:
            lastProgressRef.current[assetId] = -1;
            lastDispatchAtRef.current[assetId] = Date.now();
            addToast({
              title: `Conversion cancelled for ${getBasename(filename || assetId)}`,
              color: "default",
            });
            dispatch(removeLayerProgress(assetId));
            dispatch(removeLayer({ name: filename || "Raster", assetId, layerType: LayerType.RASTER }));
            break;
        }
      }
    },
    [fetchRasterAccess, queryClient, sessionId, dispatch, selectedLayers]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  // Raster queries for COG
  const rasterQueries = useQueries({
    queries: rasterLayers.map((layer) => ({
      queryKey: ["raster", layer.assetId, sessionId],
      queryFn: async () => {
        if (!layer.assetId) return null;
        
        const res = await api.get("/visualizations/cog", {
          params: { asset_id: layer.assetId, session_id: sessionId },
        });

        if (res.data.is_processing) {
          const existingProgress = layerProgress[layer.assetId!]?.progress;
          if (existingProgress !== null && existingProgress !== undefined && existingProgress > 0) {
            return null;
          }
          dispatch(
            updateLayerProgress({
              assetId: layer.assetId!,
              progress: {
                isProcessing: true,
                progress: 0,
                message: `Preparing ${getBasename(layer.name)}`,
                taskId: res.data.task_id,
              },
            })
          );
          return null;
        }

        const access = await fetchRasterAccess(layer.assetId!, {
          throwOnError: true,
        });
        if (!access) {
          throw new Error("Missing raster access");
        }
        return {
          assetId: layer.assetId!,
          token: access.token,
          tileBaseUrl: access.tileBaseUrl,
          expiresAt: access.expiresAt,
        };
      },
      onError: (err) => {
        if (handleTileServerUnavailable(err)) {
          return;
        } else {
          addToast({
            title: `Failed to prepare ${getBasename(layer.name)}`,
            color: "danger",
          });
        }
        if (layer.assetId) dispatch(removeLayerProgress(layer.assetId));
        dispatch(removeLayer({ name: layer.name, assetId: layer.assetId, layerType: LayerType.RASTER }));
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.assetId === layer.assetId),
      refetchInterval: (query) => (query.state.data === null ? 20000 : false),
      staleTime: Infinity,
      cacheTime: Infinity,
      gcTime: Infinity,
    })),
  });

  const rasterData = useMemo(
    () => rasterQueries.map((q) => q.data).filter((d): d is RasterData => d !== null && d !== undefined),
    [rasterQueries]
  );

  return (
    <>
      {rasterData.map((raster) => (
        <RasterLayer
          key={raster.assetId}
          name={raster.assetId} // Keep unique ID as key
          assetId={raster.assetId}
          token={raster.token}
          tileBaseUrl={raster.tileBaseUrl}
        />
      ))}
    </>
  );
});

RasterLayers.displayName = "RasterLayers";

export default RasterLayers;
