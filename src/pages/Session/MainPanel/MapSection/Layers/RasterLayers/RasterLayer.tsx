import { useQuery } from "@tanstack/react-query";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useEffect, useMemo, useRef, type FC } from "react";
import { useParams } from "react-router-dom";

interface RasterLayerProps {
  name: string;
  token: string;
  tileBaseUrl: string;
  fitOnLoad?: boolean;
  colormap?: string; // optional colormap name or custom JSON colormap
  rescale?: string; // optional rescale values e.g., "0,100"
}

interface CogInfoGeoJSON {
  bbox: [number, number, number, number];
  type: "Feature";
  geometry: {
    type: "Polygon";
    coordinates: number[][][];
  };
  properties: {
    bounds: [number, number, number, number];
    crs: string;
    band_metadata: Array<[string, Record<string, any>]>;
    band_descriptions: Array<[string, string]>;
    dtype: string;
    nodata_type: string;
    nodata_value?: number;
    colorinterp: string[];
    count: number;
  };
}

interface CogStatistics {
  [key: string]: {
    min: number;
    max: number;
    mean: number;
    count: number;
    std: number;
    percentile_2: number;
    percentile_98: number;
  };
}

const isRGBImage = (colorinterp: string[]): boolean =>
  colorinterp.length >= 3 &&
  colorinterp[0] === "red" &&
  colorinterp[1] === "green" &&
  colorinterp[2] === "blue";

const getDefaultColormap = (dtype: string): string =>
  dtype.includes("float") ? "terrain" : "viridis";

const RasterLayer: FC<RasterLayerProps> = ({
  name,
  token,
  tileBaseUrl,
  fitOnLoad = false,
  colormap,
  rescale,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const safeId = useMemo(() => name.replace(/[^a-zA-Z0-9_-]/g, "_"), [name]);
  const baseUrl = useMemo(() => tileBaseUrl.replace(/\/$/, ""), [tileBaseUrl]);

  const { current: map } = useMap();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 🧠 Fetch COG info as GeoJSON (so we get lon/lat bbox directly)
  const { data: cogInfoGeo, isLoading, isError } = useQuery({
    queryKey: ["cog-info-geojson", sessionId, name, token],
    queryFn: async () => {
      const params = new URLSearchParams({
        token,
        crs: "EPSG:4326",
      });
      const res = await fetch(`${baseUrl}/cog/info.geojson?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Failed to load COG info");
      }
      return (await res.json()) as CogInfoGeoJSON;
    },
    enabled: !!token && !!baseUrl,
    staleTime: 10 * 60 * 1000,
  });

  const cogInfo = cogInfoGeo?.properties;
  const bounds = cogInfoGeo?.bbox;
  const isSingleBand = cogInfo?.count === 1;
  const isRGB = cogInfo ? isRGBImage(cogInfo.colorinterp) : false;

  // 🧮 Fetch statistics if single-band
  const { data: cogStats } = useQuery({
    queryKey: ["cog-statistics", sessionId, name, token],
    queryFn: async () => {
      const params = new URLSearchParams({ token });
      const res = await fetch(`${baseUrl}/cog/statistics?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Failed to load COG statistics");
      }
      return (await res.json()) as CogStatistics;
    },
    enabled: !!token && !!baseUrl && isSingleBand && !isRGB,
    staleTime: 10 * 60 * 1000,
  });

  // 🧩 Build tile URL dynamically
  const tileUrl = useMemo(() => {
    if (!cogInfo || !baseUrl || !token) return null;

    const params = new URLSearchParams();
    params.set("token", token);

    if (cogInfo?.nodata_value !== undefined && cogInfo.nodata_value !== null) {
      params.set("nodata", String(cogInfo.nodata_value));
    }

    if (isRGB) {
      params.set("bidx", "1");
      params.append("bidx", "2");
      params.append("bidx", "3");

      if (cogInfo.dtype !== "uint8") {
        if (rescale) {
          params.set("rescale", rescale);
        } else {
          params.append("rescale", "0,255");
          params.append("rescale", "0,255");
          params.append("rescale", "0,255");
        }
      }
    } else if (isSingleBand) {
      params.set("bidx", "1");
      const selectedColormap = colormap || getDefaultColormap(cogInfo.dtype);
      params.set("colormap_name", selectedColormap);

      if (rescale) {
        params.set("rescale", rescale);
      } else if (cogStats?.b1) {
        const min = cogStats.b1.percentile_2 || cogStats.b1.min;
        const max = cogStats.b1.percentile_98 || cogStats.b1.max;
        params.set("rescale", `${min},${max}`);
      }
    } else {
      const numBands = Math.min(cogInfo.count, 3);
      for (let i = 1; i <= numBands; i++) params.append("bidx", String(i));
    }

    return `${baseUrl}/cog/tiles/WebMercatorQuad/{z}/{x}/{y}.png?${params.toString()}`;
  }, [cogInfo, cogStats, baseUrl, token, isRGB, isSingleBand, colormap, rescale]);

  // 🗺️ Fit map on load safely (now using lon/lat bounds)
  useEffect(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    if (fitOnLoad && map && bounds) {
      timeoutRef.current = setTimeout(() => {
        map.fitBounds(
          [
            [bounds[0], bounds[1]], // SW
            [bounds[2], bounds[3]], // NE
          ],
          { padding: 40, duration: 500 }
        );
      }, 200);
    }

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [fitOnLoad, map, bounds]);

  if (!bounds || !tileUrl || isLoading || isError || !cogInfo) return null;

  return (
    <Source
      id={`cog_source_${safeId}`}
      type="raster"
      tiles={[tileUrl]}
      tileSize={256}
      minzoom={0}
      maxzoom={22}
      bounds={bounds}
    >
      <Layer id={`cog_layer_${safeId}`} type="raster" />
    </Source>
  );
};

export default RasterLayer;
