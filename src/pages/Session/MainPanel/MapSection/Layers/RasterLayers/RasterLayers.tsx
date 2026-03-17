import { useRasterTileAccess, type RasterAccess } from "@/hooks/useRasterTileAccess";
import { useTileServerUnavailable } from "@/hooks/useTileServerUnavailable";
import {
  removeLayer,
  removeLayerProgress,
  selectIsExpanded,
  selectSelectedLayers,
} from "@/redux/slices/mapSlice";
import { getBasename } from "@/utils/files";
import { addToast } from "@heroui/react";
import { useQueries } from "@tanstack/react-query";
import React, { useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { LayerType } from "@/constants/layerTypes";
import RasterLayer from "./RasterLayer";

type RasterData = RasterAccess;

const RasterLayers = React.memo(() => {
  const dispatch = useDispatch();
  const selectedLayers = useSelector(selectSelectedLayers);
  const isExpanded = useSelector(selectIsExpanded);
  const rasterLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === LayerType.RASTER),
    [selectedLayers]
  );
  const { id: sessionId } = useParams<{ id: string }>();
  const handleTileServerUnavailable = useTileServerUnavailable();

  const { fetchRasterAccess, scheduleRasterRefresh } =
    useRasterTileAccess(sessionId);

  // Raster queries for COG (Simplified)
  const rasterQueries = useQueries({
    queries: rasterLayers.map((layer) => ({
      queryKey: ["raster", layer.assetId, sessionId],
      queryFn: async () => {
        if (!layer.assetId) return null;
        
        const access = await fetchRasterAccess(layer.assetId!, {
          throwOnError: true,
        });
        if (!access) {
          throw new Error("Missing raster access");
        }
        return {
          assetId: layer.assetId!,
          token: access.token,
          internalToken: access.internalToken,
          tileBaseUrl: access.tileBaseUrl,
          expiresAt: access.expiresAt,
          metadata: access.metadata,
        };
      },
      onError: (err) => {
        if (handleTileServerUnavailable(err)) {
          return;
        } else {
          addToast({
            title: `Failed to prepare ${getBasename(layer.name)}`,
            color: "danger",
          });
        }
        if (layer.assetId) dispatch(removeLayerProgress(layer.assetId));
        dispatch(removeLayer({ name: layer.name, assetId: layer.assetId, layerType: LayerType.RASTER }));
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.assetId === layer.assetId),
      refetchInterval: (query) => (query.state.data === null ? 5000 : false), // Poll if pending (null)
      staleTime: Infinity,
      cacheTime: Infinity,
      gcTime: Infinity,
    })),
  });

  const rasterData = useMemo(
    () => rasterQueries.map((q) => q.data).filter((d): d is RasterData => d !== null && d !== undefined),
    [rasterQueries]
  );

  // Wire up proactive token refresh — scheduleRasterRefresh sets a setTimeout per layer
  // that fires TOKEN_REFRESH_WINDOW_MS before expiry and re-fetches the signed URL.
  useEffect(() => {
    if (rasterData.length > 0) {
      scheduleRasterRefresh(rasterData);
    }
  }, [rasterData, scheduleRasterRefresh]);

  return (
    <>
      {rasterData.map((raster) => (
        <RasterLayer
          key={raster.assetId}
          name={raster.assetId} // Keep unique ID as key
          assetId={raster.assetId}
          token={raster.token}
          internalToken={raster.internalToken}
          tileBaseUrl={raster.tileBaseUrl}
          metadata={raster.metadata}
        />
      ))}
    </>
  );
});

RasterLayers.displayName = "RasterLayers";

export default RasterLayers;
