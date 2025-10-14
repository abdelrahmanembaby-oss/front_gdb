import { LatLngBounds } from "leaflet";
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

interface VectorQueryData {
  name: string;
  data: GeoJSON.FeatureCollection;
  metadata: {
    bounds: [number, number, number, number];
    crs: string;
    feature_count: number;
  };
}

interface AutoFitBoundsProps {
  mapReady: boolean;
  vectorQueries: Array<{ data?: VectorQueryData | null }>;
  targetLayerName?: string | null;
}

const AutoFitBounds: React.FC<AutoFitBoundsProps> = ({
  mapReady,
  vectorQueries,
  targetLayerName,
}) => {
  const map = useMap();
  const lastFittedLayer = useRef<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!map || !mapReady || !targetLayerName) {
      lastFittedLayer.current = null;
      return;
    }

    if (lastFittedLayer.current === targetLayerName) return;

    const fitLayer = async () => {
      try {
        // Find target vector layer
        const vectorDataItem = vectorQueries
          .map((q) => q.data)
          .find((d) => d && d.name === targetLayerName);

        if (vectorDataItem && vectorDataItem.metadata?.bounds) {
          const [minX, minY, maxX, maxY] = vectorDataItem.metadata.bounds;
          const bounds = new LatLngBounds([minY, minX], [maxY, maxX]);

          timeoutRef.current = setTimeout(() => {
            map.fitBounds(bounds, { padding: [30, 30] });
            lastFittedLayer.current = targetLayerName;
          }, 500);
        }

        // TODO: Raster layer bounds can be used similarly if raster metadata exists
      } catch (error) {
        console.error("AutoFitBounds error:", error);
      }
    };

    fitLayer();

    return () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [map, mapReady, targetLayerName, vectorQueries]);

  return null;
};

export default AutoFitBounds;
