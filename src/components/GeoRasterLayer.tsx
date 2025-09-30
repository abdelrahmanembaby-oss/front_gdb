import { getCogMetadata } from "@geomatico/maplibre-cog-protocol";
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
        map.fitBounds(
          [
            [minLng, minLat],
            [maxLng, maxLat],
          ],
          {
            padding: 20,
            duration: 1000,
          }
        );
      }
    });
  }, [map, tifUrl]);

  return (
    <Source
      minzoom={0}
      id="imageSource"
      type="raster"
      url={`cog://${tifUrl}`}
      tileSize={256}
    >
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
