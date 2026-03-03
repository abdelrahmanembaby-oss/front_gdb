import { useQuery } from "@tanstack/react-query";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useEffect, useMemo, useRef, type FC } from "react";
import { useParams } from "react-router-dom";

interface RasterLayerProps {
  name: string;
  assetId: string;
  token: string;
  internalToken: string;
  tileBaseUrl: string;
  internalTileUrl: string;
  fitOnLoad?: boolean;
  colormap?: string;
  rescale?: string;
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


const isPaletteImage = (colorinterp: string[]): boolean =>
  colorinterp.some(ci => ci.toLowerCase() === "palette");

const RasterLayer: FC<RasterLayerProps> = ({
  name,
  assetId,
  token,
  internalToken,
  tileBaseUrl,
  internalTileUrl,
  fitOnLoad = false,
  colormap,
  rescale,
  metadata,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const safeId = useMemo(() => assetId.replace(/[^a-zA-Z0-9_-]/g, "_"), [assetId]);
  const baseUrl = useMemo(() => tileBaseUrl.replace(/\/$/, ""), [tileBaseUrl]);
  const queryBaseUrl = useMemo(() => internalTileUrl.replace(/\/$/, ""), [internalTileUrl]);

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

  // 🧠 Fetch COG info ONLY if precalcInfo is missing.
  // Note: We ALWAYS use queryBaseUrl (Internal) for this utility call.
  const { data: networkInfo, isLoading, isError } = useQuery({
    queryKey: ["cog-info-geojson", sessionId, assetId, internalToken],
    queryFn: async () => {
      const params = new URLSearchParams({ token: internalToken, crs: "EPSG:4326" });
      const res = await fetch(`${queryBaseUrl}/cog/info.geojson?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load COG info");
      return (await res.json()) as CogInfoGeoJSON;
    },
    enabled: !precalcInfo && !!internalToken && !!queryBaseUrl,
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

  // 🧮 Fetch statistics ONLY if precalcStats is missing.
  // Note: We ALWAYS use queryBaseUrl (Internal) for this utility call.
  const { data: networkStats } = useQuery({
    queryKey: ["cog-statistics", sessionId, assetId, internalToken],
    queryFn: async () => {
      const params = new URLSearchParams({ token: internalToken });
      const res = await fetch(`${queryBaseUrl}/cog/statistics?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load COG statistics");
      return (await res.json()) as CogStatistics;
    },
    enabled: !precalcStats && !!internalToken && !!queryBaseUrl && (!isRGB || cogInfo?.dtype !== "uint8") && !isPalette,
    staleTime: 10 * 60 * 1000,
  });

  const cogStats = precalcStats || networkStats;

  // 🧩 Build tile URL dynamically
  const tileUrl = useMemo(() => {
    if (!cogInfo || !baseUrl || !token) return null;

    const params = new URLSearchParams();
    
    // Only add token to query string for INTERNAL backend tiles
    if (!isExternal) {
      params.set("token", token);
    }

    if (cogInfo?.nodata_value !== undefined && cogInfo.nodata_value !== null) {
      params.set("nodata", String(cogInfo.nodata_value));
    }

    let queryString = "";

    if (metadata?.titiler_params) {
      // 🔹 PRE-BUILT BACKEND PARAMS (The professional path)
      // This handles complex colormaps (JSON), expressions, and algorithms reliably.
      const baseParams = params.toString();
      const titilerParams = metadata.titiler_params;
      queryString = baseParams ? `${baseParams}&${titilerParams}` : titilerParams;
    } else {
      // 🔹 DYNAMIC FRONTEND PARAMS (Fallback/Original logic)

      // Helper to get stats for a band index (supports both 'b1' and '1' keys)
      const getBandStats = (idx: number) => {
        if (!cogStats) return null;
        return (cogStats as any)[`b${idx}`] || (cogStats as any)[String(idx)];
      };

      // 🔹 Industrial Stretch Calculation: 
      // Uses mean +/- 2 standard deviations for a balanced "2% cut" look
      const calculateSmartStretch = (idx: number): string | null => {
        const stats = getBandStats(idx);
        if (!stats || stats.min == null || stats.max == null) return null;

        // If we have mean/std, use them for a better stretch than pure min/max
        if (stats.mean != null && stats.std != null) {
          const min = Math.max(stats.min, stats.mean - (2 * stats.std));
          const max = Math.min(stats.max, stats.mean + (2 * stats.std));
          return `${min.toFixed(3)},${max.toFixed(3)}`;
        }

        // Fallback to percentiles or pure min/max
        return `${stats.percentile_2 ?? stats.min},${stats.percentile_98 ?? stats.max}`;
      };

      if (metadata?.definition) {
        const def = metadata.definition;
        if (def.expression) params.set("expression", def.expression);
        if (def.algorithm) params.set("algorithm", def.algorithm);
        if (def.algorithm_params) {
          params.set("algorithm_params", typeof def.algorithm_params === "string" ? def.algorithm_params : JSON.stringify(def.algorithm_params));
        }
        if (def.colormap) {
          if (typeof def.colormap === "string") {
            params.set("colormap_name", def.colormap);
          } else {
            // Custom JSON Colormap (e.g. {"1": "#FF0000"} or [[min,max], [r,g,b,a]])
            params.set("colormap", JSON.stringify(def.colormap));
          }
        } else if (colormap) {
          params.set("colormap_name", colormap);
        }

        if (def.rescale) {
          params.set("rescale", Array.isArray(def.rescale) ? def.rescale.join(",") : String(def.rescale));
        } else if (rescale) {
          params.set("rescale", rescale);
        }

        if (def.bidx) {
          if (Array.isArray(def.bidx)) {
            def.bidx.forEach((b: number | string) => params.append("bidx", String(b)));
          } else {
            params.set("bidx", String(def.bidx));
          }
        }
      } else if (isRGB) {
        params.set("bidx", "1");
        params.append("bidx", "2");
        params.append("bidx", "3");

        if (cogInfo.dtype !== "uint8") {
          if (rescale) {
            params.set("rescale", rescale);
          } else {
            // Use smart stretch for each RGB band
            const rStretch = calculateSmartStretch(1);
            const gStretch = calculateSmartStretch(2);
            const bStretch = calculateSmartStretch(3);

            if (rStretch && gStretch && bStretch) {
              params.append("rescale", rStretch);
              params.append("rescale", gStretch);
              params.append("rescale", bStretch);
            }
          }
        }
      } else if (isPalette) {
        // 🎨 Palette-indexed image (Thematic/Classified)
        params.set("bidx", "1");
        params.set("resampling", "nearest");

        if (colormap) params.set("colormap_name", colormap);
        if (rescale) params.set("rescale", rescale);
      } else if (isSingleBand) {
        params.set("bidx", "1");
        const selectedColormap = colormap || "gray";
        params.set("colormap_name", selectedColormap);

        if (rescale) {
          params.set("rescale", rescale);
        } else {
          const stretch = calculateSmartStretch(1);
          if (stretch) params.set("rescale", stretch);
        }
      } else {
        // Multiband Data — render first 3 as RGB composite
        const numBands = Math.min(cogInfo.count, 3);
        const rescaleParts: string[] = [];

        for (let i = 1; i <= numBands; i++) {
          params.append("bidx", String(i));

          if (rescale) {
            rescaleParts.push(rescale);
          } else {
            const stretch = calculateSmartStretch(i);
            if (stretch) rescaleParts.push(stretch);
          }
        }

        if (rescaleParts.length === numBands) {
          rescaleParts.forEach(val => params.append("rescale", val));
        }
      }

      // 🔹 Legacy Expression support
      if (!metadata?.definition && metadata?.expression) {
        params.set("expression", metadata.expression);
      }

      queryString = params.toString();
    }
    if (isExternal) {
      // 🔹 External Gateway Pattern: RESTful path + query params
      return `${baseUrl}/{z}/{x}/{y}.png${queryString ? `?${queryString}` : ""}`;
    }

    return `${baseUrl}/cog/tiles/WebMercatorQuad/{z}/{x}/{y}.png?${queryString}`;
  }, [cogInfo, cogStats, baseUrl, token, isRGB, isSingleBand, colormap, rescale, isExternal, metadata]);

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
