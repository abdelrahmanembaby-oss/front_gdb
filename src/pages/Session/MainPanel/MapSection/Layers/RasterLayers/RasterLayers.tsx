import api from "@/axios/Axios";
import { useSSE } from "@/hooks/useSSE";
import {
  removeLayer,
  removeLayerProgress,
  selectIsExpanded,
  selectSelectedLayers,
  updateLayerProgress,
} from "@/redux/slices/mapSlice";
import { getBasename } from "@/utils/files";
import { addToast } from "@heroui/react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import RasterLayer from "./RasterLayer";

interface RasterData {
  name: string;
  token: string;
  tileBaseUrl: string;
}

const RasterLayers = React.memo(() => {
  const dispatch = useDispatch();
  const selectedLayers = useSelector(selectSelectedLayers);
  const isExpanded = useSelector(selectIsExpanded);
  const rasterLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === "raster"),
    [selectedLayers]
  );
  const { id: sessionId } = useParams<{ id: string }>();
  const { subscribe } = useSSE();
  const queryClient = useQueryClient();

  const fetchTileAccess = useCallback(
    async (filename: string) => {
      const res = await api.get("/visualizations/tiles/access", {
        params: { filename, session_id: sessionId, type: "cog" },
      });
      return res.data as { token: string; tile_base_url: string };
    },
    [sessionId]
  );

  // SSE progress handler for COG
  const handleSSEMessage = useCallback(
    async (msg: any) => {
      if (msg.type !== "TASK_STATE") return;

      const filename = msg.data.filename;

      // Raster (COG) conversion progress
      if (msg.data.name === "convert_tif_to_cog") {
        switch (msg.data.status) {
          case "PROGRESS":
            dispatch(
              updateLayerProgress({
                filename,
                progress: {
                  isProcessing: true,
                  progress: msg.data.progress ?? 0,
                  message: `Converting ${getBasename(filename)}`,
                },
              })
            );
            break;
          case "SUCCESS":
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
              const access = await fetchTileAccess(filename);
              queryClient.setQueryData(["raster", filename, sessionId], {
                name: filename,
                token: access.token,
                tileBaseUrl: access.tile_base_url,
              });
            } catch (err) {
              addToast({
                title: `Failed to authorize ${filename}`,
                color: "danger",
              });
            }

            queryClient.invalidateQueries({ queryKey: ["storageUsage"] });

            setTimeout(() => {
              dispatch(removeLayerProgress(filename));
            }, 2000);
            break;
          case "FAILURE":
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
            dispatch(removeLayer({ name: filename, layerType: "raster" }));
            break;
        }
      }
    },
    [fetchTileAccess, queryClient, sessionId, dispatch]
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
          dispatch(
            updateLayerProgress({
              filename: layer.name,
              progress: {
                isProcessing: true,
                progress: 0,
                message: `Preparing ${getBasename(layer.name)}`,
              },
            })
          );
          return null;
        }

        const access = await fetchTileAccess(layer.name);
        return {
          name: layer.name,
          token: access.token,
          tileBaseUrl: access.tile_base_url,
        };
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.name === layer.name),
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
