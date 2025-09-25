import { getCogMetadata, setColorFunction } from "@geomatico/maplibre-cog-protocol";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useEffect } from "react";

const GeoRasterLayer = ({ tifUrl }) => {
  const { current: map } = useMap();

  useEffect(() => {
    if (!map) return;

    // Fit the map to the raster bounds
    getCogMetadata(tifUrl).then((metadata) => {
      if (metadata?.bbox?.length === 4) {
        const [minLng, minLat, maxLng, maxLat] = metadata.bbox;
        map.fitBounds([[minLng, minLat], [maxLng, maxLat]], {
          padding: 20,
          duration: 1000,
        });
      }
    });

    // Apply YCbCr → RGB conversion
    setColorFunction(tifUrl, (pixel, color, metadata) => {
      if (pixel.length >= 3) {
        const Y = pixel[0];
        const Cb = pixel[1];
        const Cr = pixel[2];
        const r = Math.round(Y + 1.402 * (Cr - 128));
        const g = Math.round(Y - 0.34414 * (Cb - 128) - 0.71414 * (Cr - 128));
        const b = Math.round(Y + 1.772 * (Cb - 128));
        color.set([r, g, b, 255]); // RGBA, alpha = 255
      }
    });
  }, [map, tifUrl]);

  return (
    <Source minzoom={0} id="imageSource" type="raster" url={`cog://${tifUrl}`} tileSize={256}>
      <Layer
        id="imageLayer"
        type="raster"
        paint={{
          "raster-opacity": 0.8,
        }}
      />
    </Source>
  );
};

export default GeoRasterLayer;
