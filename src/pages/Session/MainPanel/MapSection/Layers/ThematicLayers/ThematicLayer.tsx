import api from "@/axios/Axios";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";

interface ThematicLayerProps {
  layer: any;
}

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  const { mapConfig } = layer;
  const { current: map } = useMap();
  const isFittedRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { id: sessionId } = useParams<{ id: string }>();

  if (!mapConfig?.dataset) return null;

  const { id, bounds, maplibre } = mapConfig;

  const { data: tileAccess } = useQuery({
    queryKey: ["thematic-tile", sessionId, mapConfig.dataset],
    queryFn: async () => {
      const res = await api.get("/visualizations/tiles/access", {
        params: { filename: mapConfig.dataset, session_id: sessionId, type: "pmtiles" },
      });
      return res.data as { token: string; tile_base_url: string };
    },
    enabled: !!sessionId && !!mapConfig?.dataset,
    staleTime: 10 * 60 * 1000,
  });

  // ✅ Auto-fit bounds once when layer loads (with 210ms delay)
  useEffect(() => {
    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    if (
      !map ||
      !Array.isArray(bounds) ||
      bounds.length !== 2 ||
      isFittedRef.current
    )
      return;

    timeoutRef.current = setTimeout(() => {
      if (map && !isFittedRef.current) {
        try {
          map.fitBounds(bounds, { padding: 40, duration: 500 });
          isFittedRef.current = true;
        } catch (err) {
          console.warn(`Failed to fit bounds for thematic layer ${id}:`, err);
        }
      }
    }, 210);

    // Cleanup function
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [map, bounds, id]);

  if (!tileAccess?.token || !tileAccess.tile_base_url) return null;

  const baseUrl = tileAccess.tile_base_url.replace(/\/$/, "");
  const fullUrl = `pmtiles://${baseUrl}/pmtiles?token=${encodeURIComponent(tileAccess.token)}`;

  return (
    <Source id={id} type="vector" url={fullUrl}>
      {maplibre?.layers?.map((mlLayer: any) => {
        return (
          <Layer
            key={mlLayer.id}
            id={mlLayer.id}
            type={mlLayer.type}
            source={id}
            source-layer={mlLayer["source-layer"]} // ✅ REQUIRED
            paint={mlLayer.paint}
          />
        );
      })}
    </Source>
  );
};

export default ThematicLayer;
