import { useRasterTileAccess, type RasterAccess } from "@/hooks/useRasterTileAccess";
import type { MapLayer } from "@/types/map.types";
import { queryKeys } from "@/utils/queryKeys";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";

type RasterLayerWithAsset = MapLayer & { assetId: string; name: string };

interface UseRasterLayerDataOptions {
  sessionId?: string;
  rasterLayers: MapLayer[];
  enabled?: boolean;
  onError?: (layer: RasterLayerWithAsset, error: unknown) => void;
}

export interface RasterLayerData extends RasterAccess {
  name: string;
}

export const useRasterLayerData = ({
  sessionId,
  rasterLayers,
  enabled = true,
  onError,
}: UseRasterLayerDataOptions) => {
  const { fetchRasterAccess } = useRasterTileAccess(sessionId);

  const normalizedLayers = useMemo(
    () =>
      rasterLayers.filter(
        (layer): layer is RasterLayerWithAsset =>
          typeof layer.assetId === "string" && typeof layer.name === "string"
      ),
    [rasterLayers]
  );

  const rasterQueries = useQueries({
    queries: normalizedLayers.map((layer) => ({
      queryKey: queryKeys.raster(layer.assetId, sessionId!),
      queryFn: async (): Promise<RasterLayerData | null> => {
        const access = await fetchRasterAccess(layer.assetId, {
          throwOnError: true,
        });
        if (!access) {
          throw new Error("Missing raster access");
        }
        return {
          ...access,
          name: layer.name,
        };
      },
      enabled: enabled && !!sessionId,
      refetchInterval: (query) => (query.state.data === null ? 5000 : false),
      staleTime: Infinity,
      gcTime: Infinity,
      onError: onError ? (error: unknown) => onError(layer, error) : undefined,
    })),
  });

  const rasterData = useMemo(
    () =>
      rasterQueries
        .map((query) => query.data)
        .filter((data): data is RasterLayerData => data !== null && data !== undefined),
    [rasterQueries]
  );

  const isAnyLoading = rasterQueries.some((q) => q.isLoading);

  return {
    rasterQueries,
    rasterData,
    isAnyLoading,
  };
};
