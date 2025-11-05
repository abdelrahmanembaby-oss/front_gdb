import { config } from "@/config/config";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import React, { useEffect, useRef } from "react";

interface ThematicLayerProps {
  layer: any;
}

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  const { mapConfig } = layer;
  const { current: map } = useMap();
  const isFittedRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  if (!mapConfig?.pmtiles_url) return null;

  const { id, pmtiles_url, bounds, maplibre } = mapConfig;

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

  const BACKEND_URL = config.apiBaseUrl
    ? new URL(config.apiBaseUrl).origin
    : "";

  const fullUrl = `pmtiles://${BACKEND_URL}${pmtiles_url}`;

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
