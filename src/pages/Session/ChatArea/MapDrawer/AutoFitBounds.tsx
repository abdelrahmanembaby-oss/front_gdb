import bbox from "@turf/bbox";
import { LatLngBounds } from "leaflet";
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

interface AutoFitBoundsProps {
  mapReady: boolean;
  vectorQueries: Array<{
    data?: { name: string; data: GeoJSON.FeatureCollection };
  }>;
  rasterQueries: Array<{
    data?: { url: string; name: string };
  }>;
  targetLayerName?: string | null;
}

const AutoFitBounds: React.FC<AutoFitBoundsProps> = ({
  mapReady,
  vectorQueries,
  rasterQueries,
  targetLayerName,
}) => {
  const map = useMap();
  const lastFittedLayer = useRef<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!map || !mapReady || !targetLayerName) {
      lastFittedLayer.current = null;
      return;
    }

    // Avoid re-fitting the same layer multiple times unnecessarily
    if (lastFittedLayer.current === targetLayerName) return;

    const fitLayer = async () => {
      try {
        // --- VECTOR LAYERS ---
        const vectorDataItem = vectorQueries
          .map((q) => q.data)
          .find((d) => d && d.name === targetLayerName);

        if (vectorDataItem) {
          const geojson = vectorDataItem.data;
          const [minX, minY, maxX, maxY] = bbox(geojson);
          const bounds = new LatLngBounds([minY, minX], [maxY, maxX]);

          // Delay fitBounds by 600ms
          timeoutRef.current = setTimeout(() => {
            map.fitBounds(bounds, { padding: [60, 60] });
            lastFittedLayer.current = targetLayerName;
          }, 500);

          return;
        }

        // --- RASTER LAYERS ---
        const rasterDataItem = rasterQueries
          .map((q) => q.data)
          .find((d) => d && d.name === targetLayerName);

        // Example placeholder if you handle raster metadata
        // if (rasterDataItem) { ... }
      } catch (error) {
        console.error("AutoFitBounds error:", error);
      }
    };

    fitLayer();

    // Cleanup on unmount or targetLayerName change
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [map, mapReady, targetLayerName, vectorQueries, rasterQueries]);

  return null;
};

export default AutoFitBounds;
