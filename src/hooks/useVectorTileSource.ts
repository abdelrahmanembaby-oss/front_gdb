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
        const host = new URL(tokenData.url).host;
        sessionStorage.setItem(`ext_tile_key_${host}`, tokenData.token);
      } else {
        const base = vectorUrl || `${config.apiBaseUrl.replace(/\/$/, "")}/tiles/pmtiles`;
        vectorUrl = `pmtiles://${base.replace(/\/$/, "")}?token=${tokenData.token}`;
      }

      // 3. Process metadata
      let detectedGeometry = 'Polygon';
      let minzoom = rawMetadata.minzoom;
      let maxzoom = rawMetadata.maxzoom;

      // Fallback for rich layers array (like ports.geojson)
      if (Array.isArray(rawMetadata.layers) && rawMetadata.layers.length > 0) {
        if (rawMetadata.layers[0].geometry_type) {
          detectedGeometry = rawMetadata.layers[0].geometry_type;
        }
      }

      if (rawMetadata.json) {
        try {
          const parsedJson = JSON.parse(rawMetadata.json);
          
          // 🔹 Try to find the specific layer stats
          const layerStats = parsedJson.tilestats?.layers?.find((l: any) => l.layer === layerName) || parsedJson.tilestats?.layers?.[0];
          
          if (layerStats) {
            if (layerStats.geometry) detectedGeometry = layerStats.geometry;
          }

          // Tippecanoe usually puts min/max zoom at the top level of the inner JSON
          if (parsedJson.minzoom !== undefined) minzoom = Number(parsedJson.minzoom);
          if (parsedJson.maxzoom !== undefined) maxzoom = Number(parsedJson.maxzoom);
        } catch (e) {
          console.warn("[useVectorTileSource] Metadata parse failed", e);
        }
      }

      // 🔹 Overzooming Protection 🔹
      // Ensure maxzoom is at least 14 so tiles don't disappear when zooming in.
      const safeMaxZoom = (maxzoom !== undefined && maxzoom !== null) ? Math.max(Number(maxzoom), 14) : 14;

      const meta = [{ 
        id: layerName, 
        geometry: detectedGeometry, 
        minzoom: minzoom !== undefined ? Number(minzoom) : 0,
        maxzoom: safeMaxZoom,
        ...rawMetadata 
      }];

      // 🔹 PoC Integration: Merge rich metadata from access response 
      // (This carries logical view properties like 'maplibre_filter')
      const finalMeta = meta.map(m => ({ ...m, ...tokenData.metadata }));

      // Sync to Redux for global features (Zoom, etc.)
      dispatch(setVectorLayerMetadata({ assetId: targetId, metadata: finalMeta }));

      return {
        url: vectorUrl,
        token: tokenData.token,
        metadata: finalMeta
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
