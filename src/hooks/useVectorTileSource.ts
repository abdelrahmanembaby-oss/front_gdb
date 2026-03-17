import api from "@/axios/Axios";
import { TOKEN_REFRESH_WINDOW_MS } from "@/constants/tileAccess";
import { setVectorLayerMetadata } from "@/redux/slices/mapSlice";
import { useQuery } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import { config } from "@/config/config";

export interface VectorTileSource {
  url: string;
  token: string;
  expiresAt?: string;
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

      // 🚀 DYNAMIC MVT ENHANCEMENT
      // If the URL points to our internal dynamic tile server, we need to append
      // the asset ID and the tile coordinate template.
      if (vectorUrl.includes("/tiles/dynamic")) {
        vectorUrl = `${vectorUrl.replace(/\/$/, "")}/${targetId}/{z}/{x}/{y}.pbf?session_id=${sessionId}`;
      }

      // 3. Extract metadata directly from response
      let detectedGeometry = rawMetadata.geometry_type || rawMetadata.kind || "Polygon";
      let minzoom = rawMetadata.minzoom;
      let maxzoom = rawMetadata.maxzoom;

      // Fallback for rich layers array (common in vector metadata).
      // Only use layers[0].geometry_type if the top-level geometry_type is absent —
      // logical/derived views set geometry_type at the top level and the layers array
      // still reflects the physical root (e.g. Polygon source for a centroid view).
      if (Array.isArray(rawMetadata.layers) && rawMetadata.layers.length > 0) {
        const firstLayer = rawMetadata.layers[0];
        if (!rawMetadata.geometry_type && firstLayer.geometry_type) detectedGeometry = firstLayer.geometry_type;
        if (minzoom === undefined) minzoom = firstLayer.minzoom;
        if (maxzoom === undefined) maxzoom = firstLayer.maxzoom;
      }

      const safeMinZoom = minzoom !== undefined ? Number(minzoom) : 0;
      const safeMaxZoom = Math.max(maxzoom !== undefined ? Number(maxzoom) : 14, 14);

      const meta = [{
        ...rawMetadata,
        is_logical: tokenData.is_logical,
        asset_role: tokenData.asset_role,
        root_asset_id: tokenData.root_asset_id,
        parent_asset_id: tokenData.parent_asset_id,
        container_asset_id: tokenData.container_asset_id,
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
        expiresAt: tokenData.expires_at as string | undefined,
        metadata: meta
      };
    },
    enabled: (!!assetId || !!filename) && !!sessionId,
    staleTime: Infinity,
    refetchInterval: (query) => {
      const expiresAt = query.state.data?.expiresAt;
      if (!expiresAt) return false;
      const ttl = Date.parse(expiresAt) - Date.now() - TOKEN_REFRESH_WINDOW_MS;
      // Refresh TOKEN_REFRESH_WINDOW_MS before expiry; if already past the window, retry in 30s
      return ttl > 0 ? ttl : 30_000;
    },
  });

  return {
    url: data?.url || "",
    token: data?.token || "",
    expiresAt: data?.expiresAt,
    metadata: data?.metadata || [],
    isLoading,
    error
  };
};
