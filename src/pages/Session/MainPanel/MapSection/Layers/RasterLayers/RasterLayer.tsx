import { useQuery } from "@tanstack/react-query";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useEffect, useMemo, useRef, type FC } from "react";
import { useParams } from "react-router-dom";

interface RasterLayerProps {
  name: string;
  assetId: string;
  token: string;
  tileBaseUrl: string;
  fitOnLoad?: boolean;
  colormap?: string; // optional colormap name or custom JSON colormap
  rescale?: string; // optional rescale values e.g., "0,100"
  metadata?: any;
}

interface CogInfoGeoJSON {
  type: "Feature";
  bbox: [number, number, number, number];
  properties: {
    count: number;
    dtype: string;
    nodata_value?: number;
    colorinterp: string[];
    [key: string]: any;
  };
}

interface CogStatistics {
  [key: string]: {
    min: number;
    max: number;
    mean: number;
    std: number;
    percentile_2?: number;
    percentile_98?: number;
    [key: string]: any;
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
  assetId,
  token,
  tileBaseUrl,
  fitOnLoad = false,
  colormap,
  rescale,
  metadata,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const safeId = useMemo(() => assetId.replace(/[^a-zA-Z0-9_-]/g, "_"), [assetId]);
  const baseUrl = useMemo(() => tileBaseUrl.replace(/\/$/, ""), [tileBaseUrl]);

  const { current: map } = useMap();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 🧩 Transform Backend Metadata to CogInfo format if available
  const precalcInfo = useMemo(() => {
    if (!metadata?.info) return null;
    
    return {
      bbox: metadata.info.bounds,
      properties: metadata.info
    };
  }, [metadata]);

  const precalcStats = useMemo(() => {
    return metadata?.statistics || null;
  }, [metadata]);

  // 🧠 Fetch COG info as GeoJSON (SKIPPED if metadata present and valid)
  const { data: cogInfoGeo, isLoading, isError } = useQuery({
    queryKey: ["cog-info-geojson", sessionId, assetId, token],
    queryFn: async () => {
      if (precalcInfo && precalcInfo.properties.count > 0) {
        return precalcInfo as CogInfoGeoJSON;
      }
      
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
    // Only use as initialData if we have actual band counts
    initialData: (precalcInfo && precalcInfo.properties.count > 0) ? precalcInfo as CogInfoGeoJSON : undefined,
  });

  const cogInfo = cogInfoGeo?.properties;
  const bounds = cogInfoGeo?.bbox;
  const isSingleBand = cogInfo?.count === 1;
  const isRGB = cogInfo ? isRGBImage(cogInfo.colorinterp) : false;

  // 📝 Status Logging
  useEffect(() => {
    if (cogInfo) {
      const isFromBackend = !!metadata?.info && metadata.info.count > 0;
      if (isFromBackend) {
        console.info(`[RasterLayer] ${name}: Using optimized backend metadata.`);
      } else {
        console.warn(`[RasterLayer] ${name}: Backend metadata missing or invalid. Used TiTiler fallback.`);
      }
    }
  }, [cogInfo, metadata, name]);

  // 🧮 Fetch statistics if not a standard RGB image OR if it's high-bit RGB (SKIPPED if metadata present and valid)
  const { data: cogStats } = useQuery({
    queryKey: ["cog-statistics", sessionId, assetId, token],
    queryFn: async () => {
      if (precalcStats && Object.keys(precalcStats).length > 0) return precalcStats as CogStatistics;

      const params = new URLSearchParams({ token });
      const res = await fetch(`${baseUrl}/cog/statistics?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Failed to load COG statistics");
      }
      return (await res.json()) as CogStatistics;
    },
    // Enable for all non-uint8 data (including RGB) or standard multi-band
    enabled: !!token && !!baseUrl && (!isRGB || cogInfo?.dtype !== "uint8"),
    staleTime: 10 * 60 * 1000,
    // Only use as initialData if we have actual stats
    initialData: (precalcStats && Object.keys(precalcStats).length > 0) ? precalcStats as CogStatistics : undefined,
  });

  // 🧩 Build tile URL dynamically
  const tileUrl = useMemo(() => {
    if (!cogInfo || !baseUrl || !token) return null;

    const params = new URLSearchParams();
    params.set("token", token);

    if (cogInfo?.nodata_value !== undefined && cogInfo.nodata_value !== null) {
      params.set("nodata", String(cogInfo.nodata_value));
    }

    // Helper to get stats for a band index (supports both 'b1' and '1' keys)
    const getBandStats = (idx: number) => {
      if (!cogStats) return null;
      return (cogStats as any)[`b${idx}`] || (cogStats as any)[String(idx)];
    };

    if (isRGB) {
      params.set("bidx", "1");
      params.append("bidx", "2");
      params.append("bidx", "3");

      if (cogInfo.dtype !== "uint8") {
        if (rescale) {
          params.set("rescale", rescale);
        } else {
          // Use stats for each RGB band if available to prevent clipping
          const rStats = getBandStats(1);
          const gStats = getBandStats(2);
          const bStats = getBandStats(3);

          if (rStats && gStats && bStats) {
            const rRange = `${rStats.percentile_2 ?? rStats.min},${rStats.percentile_98 ?? rStats.max}`;
            const gRange = `${gStats.percentile_2 ?? gStats.min},${gStats.percentile_98 ?? gStats.max}`;
            const bRange = `${bStats.percentile_2 ?? bStats.min},${bStats.percentile_98 ?? bStats.max}`;
            params.append("rescale", rRange);
            params.append("rescale", gRange);
            params.append("rescale", bRange);
          } else {
            // Default fallback
            params.append("rescale", "0,255");
            params.append("rescale", "0,255");
            params.append("rescale", "0,255");
          }
        }
      }
    } else if (isSingleBand) {
      params.set("bidx", "1");
      const selectedColormap = colormap || getDefaultColormap(cogInfo.dtype);
      params.set("colormap_name", selectedColormap);

      if (rescale) {
        params.set("rescale", rescale);
      } else {
        const bStats = getBandStats(1);
        if (bStats) {
          const min = bStats.percentile_2 ?? bStats.min;
          const max = bStats.percentile_98 ?? bStats.max;
          params.set("rescale", `${min},${max}`);
        }
      }
    } else {
      // Multiband Data (e.g., 6 bands)
      const numBands = Math.min(cogInfo.count, 3);
      const rescaleParts: string[] = [];

      for (let i = 1; i <= numBands; i++) {
        params.append("bidx", String(i));
        
        // Find stats for this band to calculate rescaling
        const bStats = getBandStats(i);
        
        if (rescale) {
          rescaleParts.push(rescale);
        } else if (bStats) {
          const min = bStats.percentile_2 ?? bStats.min;
          const max = bStats.percentile_98 ?? bStats.max;
          rescaleParts.push(`${min},${max}`);
        } else {
          rescaleParts.push("0,255");
        }
      }

      if (rescaleParts.length > 0) {
        rescaleParts.forEach(val => params.append("rescale", val));
      }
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
