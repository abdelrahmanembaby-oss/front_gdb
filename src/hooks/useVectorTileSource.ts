import api from "@/axios/Axios";
import { TOKEN_REFRESH_WINDOW_MS } from "@/constants/tileAccess";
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

      // 🔹 Get Access Data
      const { data: tokenData } = await api.get("/visualizations/tiles/access", { params });

      const rawMetadata = tokenData.metadata || {};
      const targetId = assetId || filename || "";
      
      // Trust the backend layer_name or fallback to the ID
      const layerName = rawMetadata.tile_source_layer || rawMetadata.layer_name || targetId;

      // 2. Resolve URL
      // Always store token for host if provided
      if (tokenData.token && tokenData.url) {
        const host = new URL(tokenData.url).host;
        sessionStorage.setItem(`ext_tile_key_${host}`, tokenData.token);
      }

      let vectorUrl = tokenData.url;

      // 3. Extract metadata directly from response
      const getFirstGeom = (m: any) => {
        if (Array.isArray(m.geometry_types) && m.geometry_types.length > 0) return m.geometry_types[0];
        if (typeof m.geometry_type === 'string') return m.geometry_type;
        return null;
      };

      let detectedGeometry = getFirstGeom(rawMetadata) || rawMetadata.kind || "Polygon";
      let minzoom = rawMetadata.minzoom;
      let maxzoom = rawMetadata.maxzoom;

      // Fallback for rich layers array (common in vector metadata).
      if (Array.isArray(rawMetadata.layers) && rawMetadata.layers.length > 0) {
        const firstLayer = rawMetadata.layers[0];
        const layerGeom = getFirstGeom(firstLayer);
        if (!getFirstGeom(rawMetadata) && layerGeom) detectedGeometry = layerGeom;
        if (minzoom === undefined) minzoom = firstLayer.minzoom;
        if (maxzoom === undefined) maxzoom = firstLayer.maxzoom;
      }

      const safeMinZoom = minzoom !== undefined ? Number(minzoom) : 0;
      const safeMaxZoom = Math.max(maxzoom !== undefined ? Number(maxzoom) : 14, 14);

      const meta = [{
        ...rawMetadata,
        id: layerName,
        geometry: detectedGeometry,
        minzoom: safeMinZoom,
        maxzoom: safeMaxZoom,
      }];

      // Sync to Redux
      dispatch(setVectorLayerMetadata({ assetId: targetId, metadata: meta }));

      return {
        url: vectorUrl,
        token: tokenData.token,
        metadata: meta
      };
    },
    enabled: (!!assetId || !!filename) && !!sessionId,
    staleTime: Infinity,
  });

  return {
    url: data?.url || "",
    token: data?.token || "",
    metadata: data?.metadata || [],
    isLoading,
    error
  };
};
