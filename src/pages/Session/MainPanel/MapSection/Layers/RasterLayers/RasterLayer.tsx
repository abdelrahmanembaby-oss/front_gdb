import { useQuery } from "@tanstack/react-query";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useEffect, useMemo, useRef, type FC } from "react";

interface RasterLayerProps {
  assetId: string;
  token: string;
  tileBaseUrl: string;
  fitOnLoad?: boolean;
  metadata?: any;
}

const RasterLayer: FC<RasterLayerProps> = ({
  assetId,
  token,
  tileBaseUrl,
  fitOnLoad = false,
  metadata,
}) => {
  const safeId = useMemo(() => assetId.replace(/[^a-zA-Z0-9_-]/g, "_"), [assetId]);
  const baseUrl = useMemo(() => tileBaseUrl.replace(/\/$/, ""), [tileBaseUrl]);
  // tileBaseUrl ends with /tiles/WebMercatorQuad — strip it to get the TiTiler asset root for /statistics
  const statsBaseUrl = useMemo(() => baseUrl.replace(/\/tiles\/[^/]+$/, ""), [baseUrl]);

  const { current: map } = useMap();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const renderContract = metadata?.render_contract ?? null;

  // Transform consolidated backend metadata → cogInfo shape
  const cogInfo = useMemo(() => {
    if (!metadata) return null;

    const rasterFacts = metadata.raster_facts ?? {};

    // We favor the unified fields provided by the backend's consolidation
    return {
      bbox: metadata.bounds_wgs84 as [number, number, number, number],
      count: rasterFacts.bands_count as number,
      dtype: rasterFacts.dtype || "uint8",
      nodata_value: rasterFacts.nodata ?? null,
    };
  }, [metadata]);

  const bounds = cogInfo?.bbox ?? null;
  const renderType = (renderContract?.render_type || "").toLowerCase();
  const needsRescale = renderContract?.needs_statistics === true;
  const shouldUseStats = renderType === "continuous" && needsRescale;

  const { data: exprStats, isError: statsError } = useQuery({
    queryKey: ["tile-statistics", statsBaseUrl, assetId, metadata?.titiler_params],
    enabled: shouldUseStats && !!statsBaseUrl && !!token,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const params = new URLSearchParams();

      const backendParams = new URLSearchParams(metadata?.titiler_params || "");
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
    if (!cogInfo || !baseUrl || !token) return null;

    if (shouldUseStats && !singleBandRescale && !statsError) {
      return null;
    }

    const parts: string[] = [];
    if (metadata?.titiler_params) parts.push(metadata.titiler_params);
    if (shouldUseStats) {
      // isMultiBand is based on how many bands the stats response covered (i.e. how
      // many bands are actually being rendered), not the total band count of the file.
      // A 2-band file with bidx=[1] returns 1 band of stats → single-band rescale.
      const isMultiBand = (bandStatsList?.length ?? 0) > 1;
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
  }, [cogInfo, baseUrl, token, metadata, shouldUseStats, singleBandRescale, rgbRescaleList, bandStatsList, statsError]);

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
