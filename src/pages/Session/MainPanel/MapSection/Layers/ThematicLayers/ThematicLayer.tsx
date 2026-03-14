import api from "@/axios/Axios";
import { useVectorTileSource } from "@/hooks/useVectorTileSource";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { clearThematicLoading, setThematicLoading } from "@/redux/slices/mapSlice";
import { useParams } from "react-router-dom";
import type { MapLayer } from "@/types/map.types";

interface ThematicLayerProps {
  layer: MapLayer;
}

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  const { mapConfig } = layer;
  const { id: sessionId } = useParams<{ id: string }>();
  const { current: map } = useMap();
  const appliedRef = useRef<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const dispatch = useDispatch();

  if (!mapConfig?.id) return null;

  const { id, maplibre, data_url, join_field = "fid", asset_id } = mapConfig;

  // 1. Get Access and Tile URL
  const { url, isLoading: loadingTiles } = useVectorTileSource(asset_id, sessionId);

  // 2. Fetch Analytical Data for Join (if using Feature State)
  const { data: joinData, isLoading: loadingData } = useQuery({
    queryKey: ["join-data", asset_id, mapConfig.column, mapConfig.id],
    queryFn: async ({ signal }) => {
      if (!data_url) return null;
      const { data } = await api.get(data_url, { signal });
      // 🚀 Compatibility Layer: handle both raw object (optimized) and legacy { data: ... } wrapped object
      if (data && typeof data === 'object' && !data.data) {
        return { data: data };
      }
      return data;
    },
    enabled: !!data_url && !!asset_id,
    staleTime: 10 * 60 * 1000,
  });

  // 2b. Push loading state to Redux for UI feedback
  useEffect(() => {
    if (!mapConfig?.id) return;
    const mapId = String(mapConfig.id);
    dispatch(setThematicLoading({
      mapId,
      isLoading: !!(loadingTiles || loadingData || isApplying),
    }));
  }, [dispatch, mapConfig?.id, loadingTiles, loadingData, isApplying]);

  useEffect(() => {
    if (!mapConfig?.id) return;
    const mapId = String(mapConfig.id);
    return () => {
      dispatch(clearThematicLoading(mapId));
    };
  }, [dispatch, mapConfig?.id]);

  // 3. Apply Feature State when map and data are ready
  useEffect(() => {
    if (!map || !joinData || !joinData.data || !url) return;

    // Generate a unique key for this application to avoid redundant work
    const mapType = (mapConfig?.map_type || mapConfig?.legend?.type || "binned").toLowerCase();
    const applyKey = `${id}-${Object.keys(joinData.data).length}-${mapType}`;
    if (appliedRef.current === applyKey) return;

    const applyState = () => {
      if (!map.getSource(id)) return;
      const sourceId = id;
      const sourceLayer =
        mapConfig?.tile_source_layer ||
        maplibre?.layers?.[0]?.["source-layer"] ||
        "default";

      // Clear stale feature states before applying fresh batch
      map.removeFeatureState({ source: sourceId, sourceLayer: sourceLayer });

      setIsApplying(true);
      const dataEntries = Object.entries(joinData.data);
      const expectsNumeric = mapType === "binned" || mapType === "gradient";

      // Apply the states
      try {
        dataEntries.forEach(([fid, value]) => {
          if (expectsNumeric) {
            if (value === null || value === undefined) return;
            const numVal = typeof value === "number" ? value : Number(value);
            if (Number.isNaN(numVal)) return;
            value = numVal;
          } else {
            if (value === null || value === undefined) return;
            // Categorical match uses string keys in paint; normalize to string
            value = String(value);
          }
          const numericId = Number(fid);
          const finalId = isNaN(numericId) ? fid : numericId;

          map.setFeatureState(
            { source: sourceId, sourceLayer: sourceLayer, id: finalId },
            { value: value }
          );
        });
        appliedRef.current = applyKey;
      } finally {
        setIsApplying(false);
      }
    };

    // Use a persistent listener to handle tiles loading as the user pans/zooms
    const onData = (e: any) => {
      if (e.sourceId === id && e.isSourceLoaded) {
        applyState();
      }
    };

    map.on('sourcedata', onData);
    if (map.getSource(id) && map.isSourceLoaded(id)) applyState();

    return () => {
      map.off('sourcedata', onData);
    };
  }, [map, joinData, id, url, maplibre, mapConfig]);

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
