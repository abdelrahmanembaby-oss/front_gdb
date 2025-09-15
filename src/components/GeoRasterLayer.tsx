import parseGeoraster from "georaster";
import GeoRasterLayerForLeaflet from "georaster-layer-for-leaflet";
import React, { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

interface GeoRasterLayerProps {
  url: string;
  onError?: (error: string) => void;
}

const GeoRasterLayer: React.FC<GeoRasterLayerProps> = ({ url, onError }) => {
  const map = useMap();
  const layerRef = useRef<any>(null);

  useEffect(() => {
    const loadGeoRaster = async () => {
      try {
        const georaster = await parseGeoraster(url);

        const layer = new GeoRasterLayerForLeaflet({
          attribution: "GeoRaster",
          georaster,
          opacity: 0.7,
          resolution: 256,
          debugLevel: 0,
        });

        if (layerRef.current) {
          map.removeLayer(layerRef.current);
        }

        layerRef.current = layer;
        map.addLayer(layer);

        map.fitBounds(layer.getBounds());
      } catch (error) {
        console.error("Failed to load georaster:", error);
        onError?.(
          `Failed to load raster: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    };

    loadGeoRaster();

    return () => {
      if (layerRef.current && map) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map, url, onError]);

  return null;
};

export default GeoRasterLayer;
