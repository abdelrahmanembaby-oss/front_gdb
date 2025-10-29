import { LatLngBounds, geoJSON } from "leaflet";
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import type { MapLayer } from "../../../../types/map.types";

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
  thematicLayers?: MapLayer[];
  targetLayerName?: string | null;
}

interface AutoFitBoundsProps {
  mapReady: boolean;
  vectorQueries: Array<{ data?: VectorQueryData | null }>;
  thematicLayers?: MapLayer[];
  targetLayerForFit?: { name: string; layerType?: string } | null;
}

const AutoFitBounds: React.FC<AutoFitBoundsProps> = ({
  mapReady,
  vectorQueries,
  thematicLayers = [],
  targetLayerForFit,
}) => {
  const map = useMap();
  const lastFittedLayer = useRef<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!map || !mapReady || !targetLayerForFit) {
      lastFittedLayer.current = null;
      return;
    }

    const { name, layerType } = targetLayerForFit;

    if (lastFittedLayer.current === name) return;

    const fitLayer = async () => {
      try {
        let bounds: LatLngBounds | null = null;

        // Fit according to layerType
        if (layerType === "vector") {
          const vectorDataItem = vectorQueries
            .map((q) => q.data)
            .find((d) => d && d.name === name);

          if (vectorDataItem && vectorDataItem.metadata?.bounds) {
            const [minX, minY, maxX, maxY] = vectorDataItem.metadata.bounds;
            bounds = new LatLngBounds([minY, minX], [maxY, maxX]);
          }
        }

        if (layerType === "thematic") {
          const thematicLayer = thematicLayers.find(
            (l) => l.name === name && l.layerType === "thematic"
          );

          if (thematicLayer?.mapConfig?.geojson) {
            const geojsonData =
              typeof thematicLayer.mapConfig.geojson === "string"
                ? JSON.parse(thematicLayer.mapConfig.geojson)
                : thematicLayer.mapConfig.geojson;
            bounds = geoJSON(geojsonData).getBounds();
          }
        }

        if (bounds) {
          timeoutRef.current = window.setTimeout(() => {
            map.fitBounds(bounds, { padding: [30, 30] });
            lastFittedLayer.current = name;
          }, 500);
        }
      } catch (error) {
        console.error("AutoFitBounds error:", error);
      }
    };

    fitLayer();

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [map, mapReady, targetLayerForFit, vectorQueries, thematicLayers]);

  return null;
};


export default AutoFitBounds;