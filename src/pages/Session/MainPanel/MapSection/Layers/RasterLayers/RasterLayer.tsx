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
  colormap?: string;
  rescale?: string;
  metadata?: any;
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
  tileBaseUrl,
  fitOnLoad = false,
  colormap,
  rescale,
  metadata,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const safeId = useMemo(() => assetId.replace(/[^a-zA-Z0-9_-]/g, "_"), [assetId]);
  const baseUrl = useMemo(() => tileBaseUrl.replace(/\/$/, ""), [tileBaseUrl]);
  // tileBaseUrl ends with /tiles/WebMercatorQuad — strip it to get the TiTiler asset root for /statistics
  const statsBaseUrl = useMemo(() => baseUrl.replace(/\/tiles\/[^/]+$/, ""), [baseUrl]);

  const { current: map } = useMap();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Transform consolidated backend metadata → cogInfo shape
  const cogInfo = useMemo(() => {
    if (!metadata) return null;

    const gdalToTitiler: Record<string, string> = {
      Byte: "uint8", UInt16: "uint16", Int16: "int16",
      UInt32: "uint32", Int32: "int32", Float32: "float32", Float64: "float64",
    };
    const rasterFacts = metadata.raster_facts ?? {};
    const bands = metadata.bands ?? [];
    const rawDtype = rasterFacts.dtype || bands?.[0]?.type || "uint8";
    const dtype = gdalToTitiler[rawDtype] ?? rawDtype;

    // We favor the unified fields provided by the backend's consolidation
    return {
      bbox: metadata.bounds_wgs84 as [number, number, number, number],
      count: rasterFacts.bands_count as number,
      dtype,
      nodata_value: rasterFacts.nodata ?? bands?.[0]?.noDataValue ?? null,
      colorinterp: bands.map((b: any) =>
        (b.colorInterpretation ?? "").toLowerCase()
      ),
    };
  }, [metadata]);

  const bounds = cogInfo?.bbox ?? null;
  const isSingleBand = cogInfo?.count === 1;
  const isRGB = cogInfo ? isRGBImage(cogInfo.colorinterp) : false;
  const isPalette = cogInfo ? isPaletteImage(cogInfo.colorinterp) : false;

  const logicalDef = metadata?.definition ?? null;
  const visuals = metadata?.visuals ?? null;
  const algorithm = logicalDef?.algorithm ?? null;
  const algorithmParams = logicalDef?.algorithm_params ?? null;
  const defColormap = visuals?.colormap ?? null;
  const isDiscreteColormap = useMemo(() => {
    if (!defColormap) return false;
    if (typeof defColormap === "string") return false;
    return true;
  }, [defColormap]);

  // Fetch stats for ALL non-discrete, non-palette rasters that need rescale.
  // This covers: plain COGs, algorithm views, and bidx-only views.
  const narrowUint8Range = useMemo(() => {
    if (!isSingleBand || cogInfo?.dtype !== "uint8") return false;
    const band = metadata?.bands?.find((b: any) => b.band === 1 || b.index === 1);
    if (!band) return false;
    const s = band.stats ?? band;
    const min = s.min;
    const max = s.max;
    if (min == null || max == null) return false;
    return (max - min) < 20;
  }, [isSingleBand, cogInfo, metadata]);

  const needsRescale = !isDiscreteColormap && !isPalette && (
    cogInfo?.dtype !== "uint8" || narrowUint8Range
  );

  const { data: exprStats, isError: statsError } = useQuery({
    queryKey: ["tile-statistics", statsBaseUrl, assetId, algorithm, algorithmParams, logicalDef?.bidx],
    enabled: needsRescale && !!statsBaseUrl && !!token,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const params = new URLSearchParams();

      if (algorithm === "numpy_expression" && algorithmParams?.expression) {
        params.set("algorithm", "numpy_expression");
        params.set("algorithm_params", JSON.stringify(algorithmParams));
      } else if (algorithm) {
        params.set("algorithm", algorithm);
        if (algorithmParams) params.set("algorithm_params", JSON.stringify(algorithmParams));
      } else if (logicalDef?.bidx) {
        // bidx-only logical view (no expression/algorithm) — forward bidx so stats match rendered bands
        const bidx = logicalDef.bidx;
        if (Array.isArray(bidx)) {
          bidx.forEach((b: number) => params.append("bidx", String(b)));
        } else {
          params.set("bidx", String(bidx));
        }
      }
      // For plain physical COGs with no definition, no extra params — TiTiler reads all bands

      if (logicalDef?.unscale) params.set("unscale", "true");
      if (cogInfo?.nodata_value != null) params.set("nodata", String(cogInfo.nodata_value));
      params.set("api_key", token);

      const res = await fetch(`${statsBaseUrl}/statistics?${params}`);
      if (!res.ok) return null;
      return res.json();
    },
  });

  // Parse all band entries from stats response into an ordered list
  const bandStatsList = useMemo(() => {
    if (!exprStats) return null;
    const entries = Object.values(exprStats) as any[];
    if (!entries.length) return null;
    return entries.map((s: any) => ({
      p2: s.percentile_2 ?? s.min,
      p98: s.percentile_98 ?? s.max,
    }));
  }, [exprStats]);

  // Single-band p2/p98 rescale string (first band)
  const singleBandRescale = useMemo(() => {
    if (!bandStatsList?.length) return null;
    const { p2, p98 } = bandStatsList[0];
    if (p2 == null || p98 == null) return null;
    return `${p2},${p98}`;
  }, [bandStatsList]);

  // Per-band rescale list for RGB composites — one "p2,p98" string per band.
  // Only returns a list if ALL 3 bands have valid stats; null otherwise so
  // callers don't accidentally use a partial list.
  const rgbRescaleList = useMemo(() => {
    if (!bandStatsList || bandStatsList.length < 3) return null;
    const list = bandStatsList.slice(0, 3).map(({ p2, p98 }) =>
      p2 != null && p98 != null ? `${p2},${p98}` : null
    );
    return list.every(Boolean) ? (list as string[]) : null;
  }, [bandStatsList]);

  // Build tile URL
  const tileUrl = useMemo(() => {
    if (!cogInfo || !baseUrl || !token) return null;

    const params = new URLSearchParams();
    if (cogInfo.nodata_value != null) {
      params.set("nodata", String(cogInfo.nodata_value));
    }

    let queryString = "";

    if (metadata?.titiler_params) {
      // Pre-built backend params (logical views)
      // 🛡️ CRITICAL FIX: Wait for global statistics before rendering the layer.
      // If we render now without a global 'rescale', every tile will auto-stretch
      // independently, causing the 'checkerboard' effect.
      // If stats failed (statsError), unblock and render anyway — TiTiler will
      // auto-stretch per-tile which is imperfect but better than an invisible layer.
      if (needsRescale && !singleBandRescale && !statsError) {
        return null;
      }

      const parts: string[] = [];
      if (params.toString()) parts.push(params.toString());
      parts.push(metadata.titiler_params);
      if (!isDiscreteColormap && !isPalette) {
        const isMultiBand = (logicalDef?.bidx?.length ?? 0) > 1 || (bandStatsList?.length ?? 0) > 1;
        if (isMultiBand && rgbRescaleList?.length) {
          rgbRescaleList.forEach(r => parts.push(`rescale=${encodeURIComponent(r)}`));
        } else if (singleBandRescale) {
          parts.push(`rescale=${encodeURIComponent(singleBandRescale)}`);
        }
      }
      queryString = parts.join("&");
    } else {
      // Dynamic frontend params (plain COG, no logical view)
      const getBandStats = (idx: number) => {
        const bandMeta = metadata?.bands;
        if (!bandMeta?.length) return null;
        const band = bandMeta.find((b: any) => b.band === idx || b.index === idx);
        if (!band) return null;
        // Support both legacy nested stats and flattened band stats.
        const s = band.stats ?? band;
        const min = s.min;
        const max = s.max;
        const mean = s.mean;
        const std = s.stddev ?? s.std;
        return min != null ? { min, max, mean, std } : null;
      };

      const calculateSmartStretch = (idx: number): string | null => {
        const stats = getBandStats(idx);
        if (!stats || stats.min == null || stats.max == null) return null;
        if (stats.mean != null && stats.std != null) {
          const min = Math.max(stats.min, stats.mean - (2 * stats.std));
          const max = Math.min(stats.max, stats.mean + (2 * stats.std));
          return `${min.toFixed(3)},${max.toFixed(3)}`;
        }
        return `${stats.min},${stats.max}`;
      };

      if (metadata?.definition) {
        const def = metadata.definition;
        if (def.algorithm) params.set("algorithm", def.algorithm);
        if (def.algorithm_params) {
          params.set("algorithm_params", typeof def.algorithm_params === "string"
            ? def.algorithm_params
            : JSON.stringify(def.algorithm_params));
        }
        if (visuals?.colormap) {
          if (typeof visuals.colormap === "string") {
            params.set("colormap_name", visuals.colormap);
          } else {
            params.set("colormap", JSON.stringify(visuals.colormap));
          }
        } else if (colormap) {
          params.set("colormap_name", colormap);
        }

        if (rescale && !isPalette) {
          params.set("rescale", rescale);
        } else if (singleBandRescale) {
          params.set("rescale", singleBandRescale);
        } else {
          const stretch = calculateSmartStretch(1);
          if (stretch) params.set("rescale", stretch);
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
          if (rgbRescaleList?.length === 3) {
            rgbRescaleList.forEach(r => params.append("rescale", r));
          } else if (rescale && !isPalette) {
            params.set("rescale", rescale);
          } else {
            // Fallback to per-band metadata stats while TiTiler stats are loading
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
        params.set("bidx", "1");
        params.set("resampling", "nearest");
        if (colormap) params.set("colormap_name", colormap);
      } else if (isSingleBand) {
        params.set("bidx", "1");
        params.set("colormap_name", colormap || "gray");
        if (rescale && !isPalette) {
          params.set("rescale", rescale);
        } else if (singleBandRescale) {
          params.set("rescale", singleBandRescale);
        } else {
          // Fallback to metadata stats while TiTiler stats are loading
          const stretch = calculateSmartStretch(1);
          if (stretch) params.set("rescale", stretch);
        }
      } else {
        // Multiband — render first 3 as RGB composite
        const numBands = Math.min(cogInfo.count, 3);
        for (let i = 1; i <= numBands; i++) {
          params.append("bidx", String(i));
        }
        if (rgbRescaleList?.length === numBands) {
          rgbRescaleList.forEach(r => params.append("rescale", r));
        } else if (rescale && !isPalette) {
          // Single rescale value applied to all bands
          for (let i = 0; i < numBands; i++) params.append("rescale", rescale);
        } else {
          // Fallback to per-band metadata stats
          const rescaleParts: string[] = [];
          for (let i = 1; i <= numBands; i++) {
            const stretch = calculateSmartStretch(i);
            if (stretch) rescaleParts.push(stretch);
          }
          if (rescaleParts.length === numBands) {
            rescaleParts.forEach(val => params.append("rescale", val));
          }
        }
      }

      queryString = params.toString();
    }

    const apiKeyParam = `api_key=${encodeURIComponent(token)}`;
    const finalQuery = queryString ? `${queryString}&${apiKeyParam}` : apiKeyParam;

    return `${baseUrl}/{z}/{x}/{y}.png${finalQuery ? `?${finalQuery}` : ""}`;
  }, [cogInfo, baseUrl, token, isRGB, isSingleBand, isPalette, colormap, rescale, metadata,
      needsRescale, singleBandRescale, rgbRescaleList, isDiscreteColormap]);

  // Fit map on load
  useEffect(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (fitOnLoad && map && bounds) {
      timeoutRef.current = setTimeout(() => {
        map.fitBounds(
          [[bounds[0], bounds[1]], [bounds[2], bounds[3]]],
          { padding: 40, duration: 500 }
        );
      }, 200);
    }
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [fitOnLoad, map, bounds]);

  if (!tileUrl || !cogInfo) return null;

  return (
    <Source
      id={`cog_source_${safeId}`}
      type="raster"
      tiles={[tileUrl]}
      tileSize={256}
      minzoom={0}
      maxzoom={22}
      {...(bounds ? { bounds } : {})}
    >
      <Layer id={`cog_layer_${safeId}`} type="raster" />
    </Source>
  );
};

export default RasterLayer;
