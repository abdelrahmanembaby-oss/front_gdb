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

  if (!mapConfig?.id) return null;

  const { id, maplibre, data_url, join_field = "fid", asset_id } = mapConfig;

  // 1. Get Access and Tile URL
  const { url, isLoading: loadingTiles } = useVectorTileSource(asset_id, sessionId);

  // 2. Fetch Analytical Data for Join (if using Feature State)
  const { data: joinData, isLoading: loadingData } = useQuery({
    queryKey: ["join-data", asset_id, mapConfig.column],
    queryFn: async () => {
      if (!data_url) return null;
      const { data } = await api.get(data_url);
      return data;
    },
    enabled: !!data_url && !!asset_id,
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
      
      const dataEntries = Object.entries(joinData.data);
      console.log(`[ThematicLayer] Debug: mapConfig for ${mapConfig.name}:`, mapConfig);
      
      // 🕵️ ADVANCED DIAGNOSTIC
      const features = map.querySourceFeatures(sourceId, { sourceLayer });
      if (features.length > 0) {
        const sample = features[0];
        console.log(`[ThematicLayer] Tile Inspection for '${sourceLayer}':`, {
          totalFeaturesInView: features.length,
          firstFeatureId: sample.id,
          idType: typeof sample.id,
          hasJoinFieldInProps: join_field in sample.properties,
          sampleProperties: sample.properties
        });

        const tileIds = new Set(features.map(f => String(f.id)));
        const matchCount = dataEntries.filter(([fid]) => tileIds.has(String(fid))).length;
        console.log(`[ThematicLayer] Join Match Rate: ${matchCount}/${features.length} features in view matched.`);
      }

      // Apply the states
      dataEntries.forEach(([fid, value]) => {
        const numericId = Number(fid);
        const finalId = isNaN(numericId) ? fid : numericId;

        map.setFeatureState(
          { source: sourceId, sourceLayer: sourceLayer, id: finalId },
          { value: value }
        );
      });
      
      appliedRef.current = applyKey;
    };

    // Use a persistent listener to handle tiles loading as the user pans/zooms
    const onData = (e: any) => {
      if (e.sourceId === id && e.isSourceLoaded) {
        applyState();
      }
    };

    map.on('sourcedata', onData);
    if (map.isSourceLoaded(id)) applyState();

    return () => {
      map.off('sourcedata', onData);
    };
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
