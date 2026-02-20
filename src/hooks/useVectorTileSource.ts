import api from "@/axios/Axios";
import { setVectorLayerMetadata } from "@/redux/slices/mapSlice";
import { useQuery } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import { config } from "@/config/config";

export interface VectorTileSource {
  url: string;
  token: string;
  metadata: any[];
  isLoading: boolean;
  error: any;
}

/**
 * Custom hook to fetch tile access and construct URL for a vector asset.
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

      // 1. Get Access Data
      const { data: tokenData } = await api.get("/visualizations/tiles/access", { params });

      const rawMetadata = tokenData.metadata || {};
      const isExternal = !!rawMetadata.is_external;
      const targetId = assetId || filename || "";
      const layerName = rawMetadata.layer_name || targetId;

      // 2. Resolve URL
      // If external, use standard vector. If internal, use pmtiles:// range-proxy
      let vectorUrl = tokenData.url;
      if (isExternal) {
        sessionStorage.setItem("ext_tile_key", tokenData.token);
      } else {
        const base = vectorUrl || `${config.apiBaseUrl.replace(/\/$/, "")}/tiles/pmtiles`;
        vectorUrl = `pmtiles://${base.replace(/\/$/, "")}?token=${tokenData.token}`;
      }

      // 3. Process metadata
      let detectedGeometry = 'Polygon';
      if (rawMetadata.json) {
        try {
          const parsedJson = JSON.parse(rawMetadata.json);
          const layerStats = parsedJson.tilestats?.layers?.find((l: any) => l.layer === layerName);
          if (layerStats?.geometry) detectedGeometry = layerStats.geometry;
        } catch (e) {
          console.warn("[useVectorTileSource] Metadata parse failed", e);
        }
      }

      const meta = [{ id: layerName, geometry: detectedGeometry, ...rawMetadata }];

      // Sync to Redux for global features (Zoom, etc.)
      dispatch(setVectorLayerMetadata({ assetId: targetId, metadata: meta }));

      return {
        url: vectorUrl,
        token: tokenData.token,
        metadata: meta
      };
    },
    enabled: (!!assetId || !!filename) && !!sessionId,
    staleTime: 5 * 60 * 1000,
  });

  return {
    url: data?.url || "",
    token: data?.token || "",
    metadata: data?.metadata || [],
    isLoading,
    error
  };
};
