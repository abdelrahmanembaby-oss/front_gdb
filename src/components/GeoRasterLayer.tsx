import { Layer, Source } from "@vis.gl/react-maplibre";
import { type FC, useMemo } from "react";

interface GeoRasterLayerProps {
  tifUrl: string;
}

const GeoRasterLayer: FC<GeoRasterLayerProps> = ({ tifUrl }) => {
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
