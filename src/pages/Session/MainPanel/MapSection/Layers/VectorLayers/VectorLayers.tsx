import api from "@/axios/Axios";
import { useSSE } from "@/hooks/useSSE";
import type { VectorLayerMetadata } from "@/redux/slices/mapSlice";
import { useTileServerUnavailable } from "@/hooks/useTileServerUnavailable";
import {
  removeLayer,
  removeLayerProgress,
  selectIsExpanded,
  selectSelectedLayers,
  selectVectorLayersMetadata,
  setVectorLayerMetadata,
  updateLayerProgress,
} from "@/redux/slices/mapSlice";
import { getBasename } from "@/utils/files";
import { encodeGdbLayerName, parseGdbLayerName } from "@/utils/gdb";
import { addToast } from "@heroui/react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { PMTiles } from "pmtiles";
import React, { useCallback, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import VectorLayer from "./VectorLayer";
import { getTileBaseUrl } from "@/utils/tileServer";
import { TaskStatus } from "@/constants/taskStatus";
import { LayerType } from "@/constants/layerTypes";
import { SSEEventType } from "@/constants/sseEvents";
import { getTaskMetadata, getTaskProgress } from "@/utils/taskUtils";

interface VectorData {
  name: string;
  url: string;
}

const VectorLayers: React.FC = () => {
  const dispatch = useDispatch();
  const selectedLayers = useSelector(selectSelectedLayers);
  const isExpanded = useSelector(selectIsExpanded);
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);
  const vectorLayers = selectedLayers.filter((l) => l.layerType === LayerType.VECTOR);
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
  const tileBaseUrl = getTileBaseUrl();

  const fetchTileAccess = useCallback(
    async (assetId: string, layer?: string) => {
      const res = await api.get("/visualizations/tiles/access", {
        params: { asset_id: assetId, layer, session_id: sessionId, type: "pmtiles" },
      });
      return res.data as { token: string };
    },
    [sessionId]
  );

  const buildPmtilesUrl = useCallback((token: string) => {
    const baseUrl = tileBaseUrl.replace(/\/$/, "");
    return `pmtiles://${baseUrl}/pmtiles?token=${encodeURIComponent(token)}`;
  }, [tileBaseUrl]);

  const fetchAndSetPMTilesMetadata = async (
    url: string,
    assetId: string
  ): Promise<VectorLayerMetadata[]> => {
    try {
      const cleanUrl = url.startsWith("pmtiles://")
        ? url.replace("pmtiles://", "")
        : url;
      const pmtiles = new PMTiles(cleanUrl);
      const metadata: any = await pmtiles.getMetadata();

      const vectorLayersFromMetadata = Array.isArray(metadata.vector_layers)
        ? metadata.vector_layers
        : [];

      const tilestatsLayers = Array.isArray(metadata?.tilestats?.layers)
        ? metadata.tilestats.layers
        : [];

      const idToGeometry = new Map<string, string>();
      for (const l of tilestatsLayers) {
        const id = l?.layer;
        const geometry = l?.geometry;
        if (id && typeof geometry === "string") {
          idToGeometry.set(id, geometry);
        }
      }

      const globalMinZoom = metadata.minzoom ?? 0;
      const globalMaxZoom = metadata.maxzoom ?? 22;

      let resolvedLayers: VectorLayerMetadata[] = [];
      if (vectorLayersFromMetadata.length > 0) {
        resolvedLayers = vectorLayersFromMetadata.map((l: any, idx: number) => {
          const id = l?.id ?? l?.name ?? `layer-${idx}`;
          const geometry =
            idToGeometry.get(id) ?? l?.geometry ?? l?.geometry_type ?? "Point";
          return {
            ...l,
            id,
            geometry,
            minzoom: l?.minzoom ?? globalMinZoom,
            maxzoom: l?.maxzoom ?? globalMaxZoom,
          };
        });
      } else if (tilestatsLayers.length > 0) {
        resolvedLayers = tilestatsLayers.map((l: any, idx: number) => {
          const id = l?.layer ?? `layer-${idx}`;
          const geometry = l?.geometry ?? "Point";
          return {
            id,
            geometry,
            minzoom: globalMinZoom,
            maxzoom: globalMaxZoom,
          };
        });
      }

      // Update Redux state with the metadata
      dispatch(
        setVectorLayerMetadata({
          assetId,
          metadata: resolvedLayers,
        })
      );

      return resolvedLayers;
    } catch (err) {
      console.warn("Could not load PMTiles metadata:", err);
      handleTileServerUnavailable(err);
      dispatch(
        setVectorLayerMetadata({
          assetId,
          metadata: [],
        })
      );
      return [];
    }
  };

  const handleSSEMessage = useCallback(
    async (msg: any) => {
      if (msg.type !== SSEEventType.TASK_STATE) return;

      const task = msg.data;
      const assetId = getTaskMetadata(task, "asset_id");
      const filename = getTaskMetadata(task, "filename");
      const layer = getTaskMetadata(task, "layer") as string | undefined;
      
      if (!assetId) return;

      const layerKey = assetId; // We now use assetId as the primary key
      const displayName = layer ?? getBasename(filename || assetId);
      const progress = getTaskProgress(task);

      if (task.name === "convert_to_pmtiles") {
        switch (task.status) {
          case TaskStatus.PROGRESS:
            if (!shouldDispatchProgress(layerKey, progress)) {
              break;
            }
            dispatch(
              updateLayerProgress({
                assetId: layerKey,
                progress: {
                  isProcessing: true,
                  progress: progress,
                  message: `Converting ${displayName} to PMTiles`,
                },
              })
            );
            break;

          case TaskStatus.SUCCESS:
            lastProgressRef.current[layerKey] = 100;
            lastDispatchAtRef.current[layerKey] = Date.now();
            dispatch(
              updateLayerProgress({
                assetId: layerKey,
                progress: {
                  isProcessing: false,
                  progress: 100,
                  message: "Ready",
                },
              })
            );

            try {
              const access = await fetchTileAccess(assetId, layer);
              const url = buildPmtilesUrl(access.token);

              await fetchAndSetPMTilesMetadata(url, layerKey);

              queryClient.setQueryData(["vector", layerKey, sessionId], {
                name: layerKey,
                url,
              });
            } catch (err) {
              addToast({
                title: `Failed to authorize ${displayName}`,
                color: "danger",
              });
            }

            queryClient.invalidateQueries({ queryKey: ["storageUsage"] });

            setTimeout(() => {
              dispatch(removeLayerProgress(layerKey));
            }, 2000);
            break;

          case TaskStatus.FAILURE:
            lastProgressRef.current[layerKey] = -1;
            lastDispatchAtRef.current[layerKey] = Date.now();
            addToast({
              title: `Failed to display ${displayName}`,
              color: "danger",
            });
            dispatch(
              updateLayerProgress({
                assetId: layerKey,
                progress: {
                  isProcessing: false,
                  progress: null,
                  message: `Failed: ${displayName}`,
                },
              })
            );
            dispatch(removeLayer({ name: displayName, assetId, layerType: LayerType.VECTOR }));
            break;
        }
      }
    },
    [buildPmtilesUrl, fetchTileAccess, queryClient, sessionId, dispatch]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  // Vector queries using PMTiles endpoint
  const vectorQueries = useQueries({
    queries: vectorLayers.map((layer) => ({
      queryKey: ["vector", layer.assetId, sessionId],
      queryFn: async () => {
        if (!layer.assetId) return null;
        
        const gdbInfo = parseGdbLayerName(layer.name);
        const sourceLayer = gdbInfo?.layer;
        let res;
        try {
          res = await api.get("/visualizations/pmtiles", {
            params: { asset_id: layer.assetId, layer: sourceLayer, session_id: sessionId },
          });
        } catch (err) {
          res = await api.get("/visualizations/pmtiles", {
            params: { asset_id: layer.assetId, layer: sourceLayer, session_id: sessionId },
          });
        }

        if (res.data.is_processing) {
          dispatch(
            updateLayerProgress({
              assetId: layer.assetId,
              progress: {
                isProcessing: true,
                progress: 0,
                message: `Preparing ${gdbInfo?.layer ?? getBasename(layer.name)}`,
                taskId: res.data.task_id,
              },
            })
          );
          return null;
        }

        let access;
        try {
          access = await fetchTileAccess(layer.assetId, sourceLayer);
        } catch (err) {
          if (handleTileServerUnavailable(err)) {
            return null;
          }
          throw err;
        }
        const pmtilesUrl = buildPmtilesUrl(access.token);

        await fetchAndSetPMTilesMetadata(pmtilesUrl, layer.assetId);

        return {
          name: layer.assetId, // Logical ID as name for the VectorData object
          url: pmtilesUrl,
        };
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        !!layer.assetId &&
        selectedLayers.some((l) => l.assetId === layer.assetId),
      refetchInterval: (query) => (query.state.data === null ? 20000 : false),
      onError: (err: unknown) => {
        handleTileServerUnavailable(err);
      },
      staleTime: Infinity,
      cacheTime: Infinity,
      gcTime: Infinity,
    })),
  });

  const vectorData = vectorQueries
    .map((q) => q.data)
    .filter(
      (d): d is VectorData =>
        d !== null && d !== undefined && typeof d.url === "string" && d.url !== ""
    );

  return (
    <>
      {vectorData.map((layerData) => {
        const layerIndex = selectedLayers.findIndex(
          (l) => l.assetId === layerData.name
        );
        if (layerIndex === -1) return null;

        const metadata = vectorLayersMetadata[layerData.name] || [];
        return (
          <VectorLayer
            key={layerData.name}
            layerData={layerData}
            layerIndex={layerIndex}
            metadata={metadata}
          />
        );
      })}
    </>
  );
};

export default VectorLayers;