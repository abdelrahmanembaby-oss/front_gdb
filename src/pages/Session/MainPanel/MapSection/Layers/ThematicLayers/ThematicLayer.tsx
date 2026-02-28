import api from "@/axios/Axios";
import { useVectorTileSource } from "@/hooks/useVectorTileSource";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";

interface ThematicLayerProps {
  layer: any;
}

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  const { mapConfig } = layer;
  const { id: sessionId } = useParams<{ id: string }>();
  const { current: map } = useMap();
  const appliedRef = useRef<string | null>(null);

  if (!mapConfig?.dataset) return null;

  const { id, maplibre, data_url, join_field = "fid" } = mapConfig;
  const assetId = mapConfig.assetId || mapConfig.asset_id;
  const filename = mapConfig.dataset;

  // 1. Get Access and Tile URL
  const { url, isLoading: loadingTiles } = useVectorTileSource(assetId, sessionId, filename);

  // 2. Fetch Analytical Data for Join (if using Feature State)
  const { data: joinData, isLoading: loadingData } = useQuery({
    queryKey: ["join-data", assetId, mapConfig.column],
    queryFn: async () => {
      if (!data_url) return null;
      const { data } = await api.get(data_url);
      return data;
    },
    enabled: !!data_url && !!assetId,
    staleTime: 10 * 60 * 1000,
  });

  // 3. Apply Feature State when map and data are ready
  useEffect(() => {
    if (!map || !joinData || !joinData.data || !url) return;
    
    // Generate a unique key for this application to avoid redundant work
    const applyKey = `${id}-${Object.keys(joinData.data).length}`;
    if (appliedRef.current === applyKey) return;

    const applyState = () => {
      const sourceId = id;
      const sourceLayer = maplibre?.layers?.[0]?.["source-layer"] || "default";
      
      console.log(`[ThematicLayer] Applying feature state for ${sourceId} / ${sourceLayer}`);
      
      // MapLibre's setFeatureState is synchronous but needs the source to exist
      Object.entries(joinData.data).forEach(([fid, value]) => {
        map.setFeatureState(
          { source: sourceId, sourceLayer: sourceLayer, id: fid },
          { value: value }
        );
      });
      
      appliedRef.current = applyKey;
    };

    // If map is already idling, apply immediately. Otherwise wait for load.
    if (map.isStyleLoaded()) {
      applyState();
    } else {
      map.once('idle', applyState);
    }
  }, [map, joinData, id, url, maplibre]);

  if (loadingTiles || !url) return null;

  return (
    <Source id={id} type="vector" url={url} scheme="xyz" promoteId={join_field}>
      {maplibre?.layers?.map((mlLayer: any) => {
        return (
          <Layer
            key={mlLayer.id}
            id={mlLayer.id}
            type={mlLayer.type}
            source={id}
            source-layer={mlLayer["source-layer"]}
            paint={mlLayer.paint}
          />
        );
      })}
    </Source>
  );
};

export default ThematicLayer;
