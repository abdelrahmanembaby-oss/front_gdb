import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { type FC, useMemo } from "react";

interface GeoRasterLayerProps {
  tifUrl: string;
}

const GeoRasterLayer: FC<GeoRasterLayerProps> = ({ tifUrl }) => {
  const { current: map } = useMap();

  // Fit bounds effect
  // useEffect(() => {
  //   if (!map) return;

  //   let cancelled = false;

  //   getCogMetadata(tifUrl).then((metadata) => {
  //     if (cancelled) return;
  //     if (metadata?.bbox?.length === 4) {
  //       const [minLng, minLat, maxLng, maxLat] = metadata.bbox;
  //       map.fitBounds(
  //         [
  //           [minLng, minLat],
  //           [maxLng, maxLat],
  //         ],
  //         { padding: 20, duration: 1000 }
  //       );
  //     }
  //   });

  //   return () => {
  //     cancelled = true;
  //   };
  // }, [map, tifUrl]);

  // Memoized source + layer to avoid unnecessary re-renders
  const rasterLayer = useMemo(
    () => (
      <Source
        id="imageSource"
        type="raster"
        url={`cog://${tifUrl}`}
        tileSize={256}
        minzoom={0}
      >
        <Layer
          id="imageLayer"
          type="raster"
          paint={{ "raster-opacity": 0.8 }}
        />
      </Source>
    ),
    [tifUrl]
  );

  return rasterLayer;
};

export default GeoRasterLayer;
