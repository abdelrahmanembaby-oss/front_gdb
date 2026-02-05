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
import { useQueries, useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import VectorLayer from "./VectorLayer";
import { getTileBaseUrl } from "@/utils/tileServer";
import { TaskStatus } from "@/constants/taskStatus";
import { LayerType } from "@/constants/layerTypes";
import { SSEEventType } from "@/constants/sseEvents";
import { getTaskMetadata, getTaskProgress } from "@/utils/taskUtils";
import { config } from "@/config/config";

interface VectorData {
  name: string;
  url: string;
  assetId?: string;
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

  const tileBaseUrl = getTileBaseUrl();

  const handleSSEMessage = useCallback(
    async (msg: any) => {
      // Logic for handling other task states if needed
    },
    [dispatch]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  // Vector queries using Dynamic MVT (GeoParquet + DuckDB)
  const vectorQueries = useQueries({
    queries: vectorLayers.map((layer) => ({
      queryKey: ["vector", layer.assetId, sessionId],
      queryFn: async () => {
        if (!layer.assetId) return null;
        
        // Construct the dynamic MVT URL pointing to our DuckDB endpoint
        // Note: config.apiBaseUrl already contains /api/v1
        const dynamicUrl = `${config.apiBaseUrl.replace(/\/$/, "")}/visualizations/mvt/${layer.assetId}/{z}/{x}/{y}.pbf?session_id=${sessionId}`;
        
        // Set placeholder metadata for the dynamic 'layer' (DuckDB ST_AsMVT default)
        // This ensures the VectorLayer component generates the correct MapLibre layers.
        if (!vectorLayersMetadata[layer.assetId]) {
           dispatch(setVectorLayerMetadata({
              assetId: layer.assetId,
              metadata: [{ id: 'layer', geometry: 'Polygon' }] // Default to polygon rendering
           }));
        }

        return {
          name: layer.assetId,
          url: dynamicUrl,
          assetId: layer.assetId
        };
      },
      enabled:
        !!sessionId &&
        !!layer.assetId &&
        selectedLayers.some((l) => l.assetId === layer.assetId),
      staleTime: 5 * 60 * 1000,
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