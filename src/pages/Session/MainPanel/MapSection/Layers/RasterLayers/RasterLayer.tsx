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

const isPaletteImage = (colorinterp: string[]): boolean =>
  colorinterp.some(ci => ci.toLowerCase() === "palette");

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

  const isExternal = useMemo(() => !!metadata?.is_external, [metadata]);

  // 🧩 Transform slim backend metadata → CogInfoGeoJSON shape
  const precalcInfo = useMemo(() => {
    if (!metadata?.bands_count || !metadata?.wgs84_bounds) return null;

    const gdalToTitiler: Record<string, string> = {
      Byte: "uint8", UInt16: "uint16", Int16: "int16",
      UInt32: "uint32", Int32: "int32", Float32: "float32", Float64: "float64",
    };
    const firstBand = metadata.bands?.[0];
    const dtype = gdalToTitiler[firstBand?.type ?? ""] ?? firstBand?.type ?? "uint8";
    const colorinterp = (metadata.bands ?? []).map((b: any) =>
      (b.colorInterpretation ?? "").toLowerCase()
    );

    return {
      type: "Feature" as const,
      bbox: metadata.wgs84_bounds as [number, number, number, number],
      properties: {
        count: metadata.bands_count,
        dtype,
        nodata_value: firstBand?.noDataValue ?? null,
        colorinterp,
      },
    };
  }, [metadata]);

  // 🧠 Fetch COG info ONLY if precalcInfo is missing AND it's not an external service
  const { data: networkInfo, isLoading, isError } = useQuery({
    queryKey: ["cog-info-geojson", sessionId, assetId, token],
    queryFn: async () => {
      const params = new URLSearchParams({ token, crs: "EPSG:4326" });
      const res = await fetch(`${baseUrl}/cog/info.geojson?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load COG info");
      return (await res.json()) as CogInfoGeoJSON;
    },
    enabled: !precalcInfo && !!token && !!baseUrl && !isExternal,
    staleTime: 10 * 60 * 1000,
  });

  // Combine sources: Local always wins
  const cogInfoGeo = precalcInfo || networkInfo;
  const cogInfo = cogInfoGeo?.properties;
  const bounds = cogInfoGeo?.bbox;

  const isSingleBand = cogInfo?.count === 1;
  const isRGB = cogInfo ? isRGBImage(cogInfo.colorinterp) : false;
  const isPalette = cogInfo ? isPaletteImage(cogInfo.colorinterp) : false;

  // Transform slim bands[] stats → TiTiler format { b1: {min, max, mean, std} }
  const precalcStats = useMemo(() => {
    if (!metadata?.bands?.length) return null;
    const stats: Record<string, any> = {};
    for (const band of metadata.bands) {
      const s = band.stats;
      if (s && s.min != null && s.max != null) {
        stats[`b${band.band}`] = { min: s.min, max: s.max, mean: s.mean, std: s.stddev };
      }
    }
    return Object.keys(stats).length > 0 ? stats : null;
  }, [metadata]);

  // 🧮 Fetch statistics ONLY if precalcStats is missing AND it's not an external service
  const { data: networkStats } = useQuery({
    queryKey: ["cog-statistics", sessionId, assetId, token],
    queryFn: async () => {
      const params = new URLSearchParams({ token });
      const res = await fetch(`${baseUrl}/cog/statistics?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load COG statistics");
      return (await res.json()) as CogStatistics;
    },
    enabled: !precalcStats && !!token && !!baseUrl && (!isRGB || cogInfo?.dtype !== "uint8") && !isPalette && !isExternal,
    staleTime: 10 * 60 * 1000,
  });

  const cogStats = precalcStats || networkStats;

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

          if (rStats && gStats && bStats &&
              rStats.min != null && gStats.min != null && bStats.min != null) {
            params.append("rescale", `${rStats.percentile_2 ?? rStats.min},${rStats.percentile_98 ?? rStats.max}`);
            params.append("rescale", `${gStats.percentile_2 ?? gStats.min},${gStats.percentile_98 ?? gStats.max}`);
            params.append("rescale", `${bStats.percentile_2 ?? bStats.min},${bStats.percentile_98 ?? bStats.max}`);
          }
          // If no stats yet, omit rescale — TiTiler uses dtype-native range
        }
      }
    } else if (isPalette) {
      // 🎨 Palette-indexed image (Thematic/Classified)
      // TiTiler will use the internal color table by default.
      // We must AVOID colormap_name and rescale to preserve intended colors.
      params.set("bidx", "1");
      params.set("resampling", "nearest"); // Prevent color blurring
      
      if (colormap) {
        // Allow overriding with a custom colormap if explicitly provided
        params.set("colormap_name", colormap);
      }
      
      if (rescale) {
        // Only rescale if explicitly requested by props
        params.set("rescale", rescale);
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
      // Multiband Data (e.g., 6 bands) — render first 3 as RGB composite
      const numBands = Math.min(cogInfo.count, 3);
      const rescaleParts: string[] = [];
      let allStatsValid = true;

      for (let i = 1; i <= numBands; i++) {
        params.append("bidx", String(i));

        if (rescale) {
          rescaleParts.push(rescale);
        } else {
          const bStats = getBandStats(i);
          if (bStats && bStats.min != null && bStats.max != null) {
            rescaleParts.push(`${bStats.percentile_2 ?? bStats.min},${bStats.percentile_98 ?? bStats.max}`);
          } else {
            allStatsValid = false;
          }
        }
      }

      // Only apply rescale if we have valid ranges for ALL selected bands.
      // Partial rescale causes TiTiler to error. If stats not ready yet,
      // omit rescale — TiTiler will use the dtype native range.
      if (rescaleParts.length === numBands && (rescale || allStatsValid)) {
        rescaleParts.forEach(val => params.append("rescale", val));
      }
    }

    if (isExternal) {
      // 🔹 External Gateway Pattern: Simplified restful path
      // Format: {gateway}/{session_id}/{filename_no_ext}/{z}/{x}/{y}.png
      return `${baseUrl}/{z}/{x}/{y}.png`;
    }

    return `${baseUrl}/cog/tiles/WebMercatorQuad/{z}/{x}/{y}.png?${params.toString()}`;
  }, [cogInfo, cogStats, baseUrl, token, isRGB, isSingleBand, colormap, rescale, isExternal]);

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
