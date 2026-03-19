import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import type { MapConfig } from "@/types/map.types";
import { LayerType } from "@/constants/layerTypes";
import {
  addLayer,
  clearZoomRequest,
  requestZoomToLayer,
  selectSelectedLayers,
  selectVectorLayersMetadata,
  setIsExpanded,
} from "@/redux/slices/mapSlice";
import type { RasterAccess } from "@/hooks/useRasterTileAccess";

type ZoomTarget =
  | {
      layerType: typeof LayerType.RASTER | typeof LayerType.VECTOR;
      name: string;
      assetId?: string;
      metadata?: any;
      bounds?: any;
    }
  | { layerType: typeof LayerType.THEMATIC; mapConfig: MapConfig };

const buildZoomId = (prefix: string) => `${Date.now()}-${prefix}`;

const getBoundsFromMetadata = (metadata: any) => {
  const meta = Array.isArray(metadata) ? metadata[0] : metadata;
  return (
    meta?.raster_facts?.bounds_wgs84 ||
    meta?.bounds_wgs84 ||
    meta?.bbox ||
    meta?.layers?.[0]?.bounds_wgs84
  );
};

export const useZoomToLayer = () => {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);

  const ensureVisible = useCallback(
    (target: ZoomTarget) => {
      if (target.layerType === LayerType.THEMATIC) {
        const isSelected = selectedLayers.some(
          (layer) =>
            layer.layerType === LayerType.THEMATIC &&
            layer.mapConfig?.id === target.mapConfig.id
        );
        if (!isSelected) {
          dispatch(
            addLayer({
              name: target.mapConfig.name,
              assetId: target.mapConfig.asset_id,
              layerType: LayerType.THEMATIC,
              mapConfig: target.mapConfig,
            })
          );
        }
        return;
      }

      const isSelected = selectedLayers.some(
        (layer) =>
          layer.layerType === target.layerType &&
          (target.assetId ? layer.assetId === target.assetId : layer.name === target.name)
      );
      if (!isSelected) {
        dispatch(addLayer({ name: target.name, assetId: target.assetId, layerType: target.layerType }));
      }
    },
    [dispatch, selectedLayers]
  );
const zoomToLayer = useCallback(
  (target: ZoomTarget) => {
    ensureVisible(target);

    // Always clear first to ensure Redux registers a fresh change even if ID is same
    dispatch(clearZoomRequest());
    dispatch(setIsExpanded(true));

    if (target.layerType === LayerType.THEMATIC) {
      // 🚀 Robust Bounds Check: look at top-level first, then dive into maplibre sources
      let bounds =
        (target.mapConfig as any).bounds_wgs84 ||
        target.mapConfig.bounds;
      if (!bounds && target.mapConfig.maplibre?.sources) {
        const firstSource = Object.values(target.mapConfig.maplibre.sources)[0] as any;
        bounds = firstSource?.bounds_wgs84 || firstSource?.bounds;
      }

      dispatch(
        requestZoomToLayer({
          id: buildZoomId(target.mapConfig.id),
          layerType: LayerType.THEMATIC,
          bounds: bounds,
        })
      );
      return;
    }

    if (target.layerType === LayerType.VECTOR) {
      const assetId = target.assetId || target.name;
      const metadata = target.metadata || (assetId ? vectorLayersMetadata[assetId] : null);
      const bounds = target.bounds || getBoundsFromMetadata(metadata);

      dispatch(
        requestZoomToLayer({
          id: buildZoomId(assetId),
          layerType: target.layerType,
          assetId: target.assetId,
          name: target.name,
          bounds: bounds,
        })
      );
      return;
    }

    // RASTER: pre-resolve bounds from React Query cache if the layer is already loaded.
    const cachedAccess = target.assetId
      ? queryClient.getQueryData<RasterAccess>(["raster", target.assetId, sessionId])
      : null;

    const bounds = getBoundsFromMetadata(target.metadata) || cachedAccess?.metadata?.bounds || cachedAccess?.metadata?.wgs84_bounds;

    dispatch(
      requestZoomToLayer({
        id: buildZoomId(target.assetId || target.name),
        layerType: target.layerType,
        assetId: target.assetId,
        name: target.name,
        bounds: bounds,
      })
    );
  },
  [dispatch, ensureVisible, queryClient, sessionId, vectorLayersMetadata]
);
  return { zoomToLayer };
};
