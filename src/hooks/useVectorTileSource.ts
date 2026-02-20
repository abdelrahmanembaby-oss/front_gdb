import api from "@/axios/Axios";
import { setVectorLayerMetadata } from "@/redux/slices/mapSlice";
import { useQuery } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import { config } from "@/config/config";

export interface VectorTileSource {
  url: string;
  metadata: any[];
  isLoading: boolean;
  error: any;
}

/**
 * Custom hook to fetch tile access and construct URL for a vector asset.
 * Handles Tippecanoe metadata parsing and Redux state sync.
 * Now supports PMTiles for high-performance single-file visualization.
 */
export const useVectorTileSource = (assetId?: string, sessionId?: string, filename?: string): VectorTileSource => {
  const dispatch = useDispatch();

  const { data, isLoading, error } = useQuery({
    queryKey: ["vector-tile-source", assetId || filename, sessionId],
    queryFn: async () => {
      if ((!assetId && !filename) || !sessionId) return null;

      const params: any = { session_id: sessionId, type: "pmtiles" };
      if (assetId) {
        params.asset_id = assetId;
      } else if (filename) {
        params.filename = filename;
      }

      // 1. Get PMTiles access token
      const { data: tokenData } = await api.get("/visualizations/tiles/access", { params });

      // 2. Construct the PMTiles URL
      // Endpoint is: /api/v1/tiles/pmtiles?token=...
      // We prepend pmtiles:// so MapLibre uses our custom protocol
      const tileBase = tokenData.url;
      let pmtilesUrl: string;

      if (tileBase.includes("?key=")) {
        // 🔹 External pre-authenticated URL
        pmtilesUrl = `pmtiles://${tileBase}`;
      } else {
        // Internal range-proxy path
        const base = tileBase || `${config.apiBaseUrl.replace(/\/$/, "")}/tiles/pmtiles`;
        pmtilesUrl = `pmtiles://${base.replace(/\/$/, "")}?token=${tokenData.token}`;
      }

      // 3. Process metadata
      const rawMetadata = tokenData.metadata || {};
      let detectedGeometry = 'Polygon';
      const targetId = assetId || filename || "";
      // layer_name is the actual vector layer name baked into the PMTiles file by tippecanoe.
      // For tool-generated outputs this differs from assetId — always prefer it.
      const layerName = rawMetadata.layer_name || targetId;

      // Tippecanoe stores detailed stats in a stringified 'json' field
      if (rawMetadata.json) {
        try {
          const parsedJson = JSON.parse(rawMetadata.json);
          const layerStats = parsedJson.tilestats?.layers?.find(
            (l: any) => l.layer === layerName
          );
          if (layerStats?.geometry) {
            detectedGeometry = layerStats.geometry;
          }
        } catch (e) {
          console.warn("[useVectorTileSource] Failed to parse tippecanoe json metadata", e);
        }
      }

      const meta = [{
        id: layerName,
        geometry: detectedGeometry,
        ...rawMetadata
      }];

      // 🔹 Optimization: Dispatch to Redux immediately so 'Zoom to Layer' works
      dispatch(setVectorLayerMetadata({
        assetId: targetId,
        metadata: meta,
      }));

      return {
        url: pmtilesUrl,
        metadata: meta
      };
    },
    enabled: (!!assetId || !!filename) && !!sessionId,
    staleTime: 5 * 60 * 1000,
  });

  return {
    url: data?.url || "",
    metadata: data?.metadata || [],
    isLoading,
    error
  };
};
