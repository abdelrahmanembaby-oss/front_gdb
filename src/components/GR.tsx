import parseGeoraster from "georaster";
import GeoRasterLayerForLeaflet from "georaster-layer-for-leaflet";
import React, { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import { LAYER_Z_INDICES } from "../utils/data";

interface GeoRasterLayerProps {
  url: string;
  index: number;
  onError?: (error: string) => void;
}

const GR: React.FC<GeoRasterLayerProps> = ({ index, url, onError }) => {
  const map = useMap();
  const layerRef = useRef<GeoRasterLayerForLeaflet | null>(null);

  useEffect(() => {
    const loadGeoRaster = async () => {
      try {
        const georaster = await parseGeoraster(url);
        const layer = new GeoRasterLayerForLeaflet({
          attribution: "GeoRaster",
          georaster,
          opacity: 1,
          resolution: 512,
          caching: false,
          zIndex: LAYER_Z_INDICES.MAP_LAYER + index,
          debugLevel: 0,
        });

        if (layerRef.current) {
          map.removeLayer(layerRef.current);
        }

        layerRef.current = layer;
        map.addLayer(layer);

        // Delay fitBounds by 1 second
        const timeoutId = setTimeout(() => {
          map.fitBounds(layer.getBounds());
        }, 500);

        // Clean up timeout on unmount
        return () => clearTimeout(timeoutId);
      } catch (error) {
        console.error("Failed to load georaster:", error);
        onError?.(
          `Failed to load raster: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    };

    const cleanup = loadGeoRaster();
    return () => {
      if (layerRef.current && map) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
      // Ensure cleanup from async load
      cleanup?.then((c) => c && c());
    };
  }, [map, url, index, onError]);

  return null;
};

export default GR;
