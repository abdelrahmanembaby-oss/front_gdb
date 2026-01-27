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

      const payload = msg.data.payload || {};
      const filename = msg.data.filename || payload.filename;
      if (!filename) return;

      const isSelected = selectedLayers.some(
        (layer) => layer.layerType === LayerType.RASTER && layer.name === filename
      );
      
      const rawProgress = msg.data.progress_percent ?? msg.data.progress;

      // Raster (COG) conversion progress - listen for both names for safety
      if (msg.data.name === "standardize_raster" || msg.data.name === "convert_tif_to_cog") {
        switch (msg.data.status) {
          case TaskStatus.PROGRESS:
            if (!isSelected) return;
            if (!shouldDispatchProgress(filename, rawProgress ?? 0)) return;
            dispatch(
              updateLayerProgress({
                filename,
                progress: {
                  isProcessing: true,
                  progress: rawProgress ?? 0,
                  message: `Converting ${getBasename(filename)}`,
                  taskId: msg.data.task_id,
                },
              })
            );
            break;
          case TaskStatus.SUCCESS:
            lastProgressRef.current[filename] = 100;
            lastDispatchAtRef.current[filename] = Date.now();
            dispatch(
              updateLayerProgress({
                filename,
                progress: {
                  isProcessing: false,
                  progress: 100,
                  message: "Ready",
                },
              })
            );
            try {
              const access = await fetchRasterAccess(filename, {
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
                  title: `Failed to authorize ${filename}`,
                  color: "danger",
                });
              }
            }

            queryClient.invalidateQueries({ queryKey: ["storageUsage"] });

            setTimeout(() => {
              dispatch(removeLayerProgress(filename));
            }, 2000);
            break;
          case TaskStatus.FAILURE:
            lastProgressRef.current[filename] = -1;
            lastDispatchAtRef.current[filename] = Date.now();
            addToast({
              title: `Failed to display ${filename}`,
              color: "danger",
            });
            dispatch(
              updateLayerProgress({
                filename,
                progress: {
                  isProcessing: false,
                  progress: null,
                  message: `Failed: ${getBasename(filename)}`,
                },
              })
            );
            dispatch(removeLayerProgress(filename));
            dispatch(removeLayer({ name: filename, layerType: LayerType.RASTER }));
            break;
          case TaskStatus.REVOKED:
            lastProgressRef.current[filename] = -1;
            lastDispatchAtRef.current[filename] = Date.now();
            addToast({
              title: `Conversion cancelled for ${getBasename(filename)}`,
              color: "default",
            });
            dispatch(removeLayerProgress(filename));
            dispatch(removeLayer({ name: filename, layerType: LayerType.RASTER }));
            break;
        }
      }
    },
    [fetchRasterAccess, queryClient, sessionId, dispatch, selectedLayers, layerProgress]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  // Raster queries for COG
  const rasterQueries = useQueries({
    queries: rasterLayers.map((layer) => ({
      queryKey: ["raster", layer.name, sessionId],
      queryFn: async () => {
        const res = await api.get("/visualizations/cog", {
          params: { filename: layer.name, session_id: sessionId },
        });

        if (res.data.is_processing) {
          const existingProgress = layerProgress[layer.name]?.progress;
          if (existingProgress !== null && existingProgress !== undefined && existingProgress > 0) {
            return null;
          }
          dispatch(
            updateLayerProgress({
              filename: layer.name,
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

        const access = await fetchRasterAccess(layer.name, {
          throwOnError: true,
        });
        if (!access) {
          throw new Error("Missing raster access");
        }
        return {
          name: layer.name,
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
        dispatch(removeLayerProgress(layer.name));
        dispatch(removeLayer({ name: layer.name, layerType: LayerType.RASTER }));
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.name === layer.name),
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

  useEffect(() => {
    scheduleRasterRefresh(rasterData);
  }, [rasterData, scheduleRasterRefresh]);

  return (
    <>
      {rasterData.map((raster) => (
        <RasterLayer
          key={raster.name}
          name={raster.name}
          token={raster.token}
          tileBaseUrl={raster.tileBaseUrl}
        />
      ))}
    </>
  );
});

RasterLayers.displayName = "RasterLayers";

export default RasterLayers;
