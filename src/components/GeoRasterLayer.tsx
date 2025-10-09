import { Layer, Source } from "@vis.gl/react-maplibre";
import { type FC, useMemo } from "react";

interface GeoRasterLayerProps {
  tifUrl: string;
  name?: string;
  // Color ramp options for single-band rasters
  colorRamp?: string; // e.g., "BrewerSpectral9", "BrewerYlOrRd9", "CartoSunset7"
  minValue?: number;
  maxValue?: number;
  colorMode?: "c" | "d"; // 'c' for continuous, 'd' for discrete
}

const GeoRasterLayer: FC<GeoRasterLayerProps> = ({
  tifUrl,
  name,
  colorRamp = '["#440154","#3b528b","#21918c","#5dc963","#fde725"]',
  minValue,
  maxValue,
  colorMode = "c",
}) => {
  const safeId = useMemo(
    () => (name || tifUrl).replace(/[^a-zA-Z0-9_-]/g, "_"),
    [tifUrl, name]
  );

  // Build the COG URL with color ramp if min/max values are provided
  const cogUrl = useMemo(() => {
    if (minValue !== undefined && maxValue !== undefined) {
      // Format: cog://url#color:ColorRamp,min,max,mode
      return `cog://${tifUrl}#color:${colorRamp},${minValue},${maxValue},${colorMode}`;
    }
    return `cog://${tifUrl}`;
  }, [tifUrl, colorRamp, minValue, maxValue, colorMode]);

  return (
    <Source
      id={`cog_source_${safeId}`}
      type="raster"
      tileSize={256}
      url={cogUrl}
      minzoom={0}
    >
      <Layer id={`cog_layer_${safeId}`} type="raster" />
    </Source>
  );
};

export default GeoRasterLayer;
