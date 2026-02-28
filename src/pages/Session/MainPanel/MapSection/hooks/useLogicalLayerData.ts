import { useEffect } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import api from "@/axios/Axios";
import { useParams } from "react-router-dom";

/**
 * Hook to automatically fetch and inject column data into MapLibre feature-state
 * for logical layers. This allows MapLibre expressions to access virtual columns.
 */
export const useLogicalLayerData = (assetId: string, metadata: any[]) => {
  const { current: map } = useMap();
  const { id: sessionId } = useParams<{ id: string }>();

  useEffect(() => {
    console.log(`[useLogicalLayerData] Hook called for ${assetId}`, { hasMap: !!map, metadataCount: metadata?.length });
    if (!map || !assetId || !metadata || metadata.length === 0) return;

    const layerMeta = metadata[0];
    console.log(`[useLogicalLayerData] Layer metadata for ${assetId}:`, layerMeta);
    
    if (!layerMeta.is_logical) {
      console.log(`[useLogicalLayerData] Skipping: ${assetId} is not a logical layer`);
      return;
    }

    // Identify which columns we need to fetch
    const virtualCols = layerMeta.virtual_columns || [];
    
    // Also parse the filter string to find any other feature-state references
    const filterStr = JSON.stringify(layerMeta.maplibre_filter || "");
    const regex = /\["feature-state",\s*"([^"]+)"\]/g;
    let match;
    const inferredCols = new Set<string>(virtualCols);
    
    while ((match = regex.exec(filterStr)) !== null) {
      inferredCols.add(match[1]);
    }

    if (inferredCols.size === 0) return;

    const sourceId = assetId;

    const fetchAndInject = async () => {
      console.log(`[useLogicalLayerData] fetchAndInject starting for ${assetId}. Cols:`, Array.from(inferredCols));
      for (const col of inferredCols) {
        try {
          console.log(`[useLogicalLayerData] Requesting column data for '${col}'...`);

          const response = await api.get(`/visualizations/asset/${assetId}/column/${col}`, {
            params: { session_id: sessionId }
          });

          const { data } = response.data;
          const dataCount = Object.keys(data || {}).length;
          console.log(`[useLogicalLayerData] Received ${dataCount} values for '${col}'`);

          if (dataCount === 0) {
            console.warn(`[useLogicalLayerData] No data returned for column ${col}`);
            continue;
          }

          // MapLibre requires source to be loaded before setting state
          const source = map.getSource(sourceId);
          console.log(`[useLogicalLayerData] Checking source '${sourceId}':`, source ? "FOUND" : "NOT FOUND");

          if (!source) {
            console.warn(`[useLogicalLayerData] Source ${sourceId} not found, retrying on next idle`);
            return;
          }

          const targetLayerId = layerMeta.id || "default";
          console.log(`[useLogicalLayerData] Injecting into sourceLayer: '${targetLayerId}'`);

          // Inject into feature state
          Object.entries(data).forEach(([fid, value]) => {
            map.setFeatureState(
              { source: sourceId, sourceLayer: targetLayerId, id: fid },
              { [col]: value }
            );
          });

          console.log(`[useLogicalLayerData] Injected ${dataCount} values successfully for '${col}'`);

          // Force a repaint to ensure the filter applies
          map.triggerRepaint();
        } catch (err) {
          console.error(`[useLogicalLayerData] Failed to handle column ${col}:`, err);
        }
      }
    };

    if (map.isStyleLoaded()) {
        fetchAndInject();
    } else {
        map.once("idle", fetchAndInject);
    }

  }, [map, assetId, metadata, sessionId]);
};
