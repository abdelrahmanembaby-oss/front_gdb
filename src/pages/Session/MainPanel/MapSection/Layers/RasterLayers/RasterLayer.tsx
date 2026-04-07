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

    const rasterFacts = metadata.raster_facts ?? {};
    const bands = metadata.bands ?? [];

    // We favor the unified fields provided by the backend's consolidation
    return {
      bbox: metadata.bounds_wgs84 as [number, number, number, number],
      count: rasterFacts.bands_count as number,
      dtype: rasterFacts.dtype || "uint8",
      nodata_value: rasterFacts.nodata ?? null,
      colorinterp: bands.map((b: any) =>
        (b.colorInterpretation ?? "").toLowerCase()
      ),
    };
  }, [metadata]);

  const bounds = cogInfo?.bbox ?? null;
  const isSingleBand = cogInfo?.count === 1;
  const isRGB = cogInfo ? isRGBImage(cogInfo.colorinterp) : false;
  const isPalette = cogInfo ? isPaletteImage(cogInfo.colorinterp) : false;

  const visuals = metadata?.visuals ?? null;
  const defColormap = visuals?.colormap ?? null;
  const isDiscreteColormap = useMemo(() => {
    if (!defColormap) return false;
    if (typeof defColormap === "string") return false;
    return true;
  }, [defColormap]);

  // Fetch stats for ALL non-discrete, non-palette rasters that need rescale.
  // This covers: plain COGs and unified backend-rendered views.
  const narrowUint8Range = useMemo(() => {
    if (!isSingleBand || cogInfo?.dtype !== "uint8") return false;
    const band = metadata?.bands?.find((b: any) => b.band === 1 || b.index === 1);
    if (!band) return false;
    
    // Trust flattened band stats provided by standardized backend
    const min = band.min;
    const max = band.max;
    if (min == null || max == null) return false;
    return (max - min) < 20;
  }, [isSingleBand, cogInfo, metadata]);

  const needsRescale = !isDiscreteColormap && !isPalette && (
    cogInfo?.dtype !== "uint8" || narrowUint8Range
  );

  const { data: exprStats, isError: statsError } = useQuery({
    queryKey: ["tile-statistics", statsBaseUrl, assetId, metadata?.titiler_params],
    enabled: needsRescale && !!statsBaseUrl && !!token && !!metadata?.titiler_params,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const params = new URLSearchParams();

      const backendParams = new URLSearchParams(metadata.titiler_params);
      backendParams.forEach((v, k) => params.append(k, v));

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
    if (!cogInfo || !baseUrl || !token || !metadata?.titiler_params) return null;

    if (needsRescale && !singleBandRescale && !statsError) {
      return null;
    }

    const parts: string[] = [metadata.titiler_params];
    if (!isDiscreteColormap && !isPalette) {
      const isMultiBand = (cogInfo?.count ?? 0) > 1 || (bandStatsList?.length ?? 0) > 1;
      if (isMultiBand && rgbRescaleList?.length) {
        rgbRescaleList.forEach(r => parts.push(`rescale=${encodeURIComponent(r)}`));
      } else if (singleBandRescale) {
        parts.push(`rescale=${encodeURIComponent(singleBandRescale)}`);
      }
    }
    const queryString = parts.join("&");

    const apiKeyParam = `api_key=${encodeURIComponent(token)}`;
    const finalQuery = queryString ? `${queryString}&${apiKeyParam}` : apiKeyParam;

    return `${baseUrl}/{z}/{x}/{y}.png${finalQuery ? `?${finalQuery}` : ""}`;
  }, [cogInfo, baseUrl, token, metadata, needsRescale, singleBandRescale, rgbRescaleList, isDiscreteColormap, isPalette, bandStatsList, statsError]);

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
