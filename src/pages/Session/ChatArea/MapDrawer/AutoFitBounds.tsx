import { getCogMetadata } from "@geomatico/maplibre-cog-protocol";
import bbox from "@turf/bbox";
import { useMap } from "@vis.gl/react-maplibre";
import { useEffect, useRef } from "react";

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
  const { current: map } = useMap();
  const lastFittedLayer = useRef<string | null>(null);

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
          map.fitBounds(
            [
              [minX, minY],
              [maxX, maxY],
            ],
            { padding: 60, duration: 900, animate: true }
          );
          lastFittedLayer.current = targetLayerName;
          return;
        }

        // --- RASTER LAYERS ---
        const rasterDataItem = rasterQueries
          .map((q) => q.data)
          .find((d) => d && d.name === targetLayerName);

        if (rasterDataItem) {
          const metadata = await getCogMetadata(rasterDataItem.url);
          if (metadata?.bbox?.length === 4) {
            const [minLng, minLat, maxLng, maxLat] = metadata.bbox;
            map.fitBounds(
              [
                [minLng, minLat],
                [maxLng, maxLat],
              ],
              { padding: 60, duration: 900, animate: true }
            );
            lastFittedLayer.current = targetLayerName;
          }
        }
      } catch (error) {
        console.error("AutoFitBounds error:", error);
      }
    };

    fitLayer();
  }, [map, mapReady, targetLayerName, vectorQueries, rasterQueries]);

  return null;
};

export default AutoFitBounds;
