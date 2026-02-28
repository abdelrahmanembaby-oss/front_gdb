import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import type { MapConfig } from "@/types/map.types";
import { LayerType } from "@/constants/layerTypes";
import {
  addLayer,
  requestZoomToLayer,
  selectSelectedLayers,
  selectVectorLayersMetadata,
  setIsExpanded,
} from "@/redux/slices/mapSlice";
import type { RasterAccess } from "@/hooks/useRasterTileAccess";

type ZoomTarget =
  | { layerType: typeof LayerType.RASTER | typeof LayerType.VECTOR; name: string; assetId?: string }
  | { layerType: typeof LayerType.THEMATIC; mapConfig: MapConfig };

const buildZoomId = (prefix: string) => `${Date.now()}-${prefix}`;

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
              name: target.mapConfig.dataset,
              assetId: target.mapConfig.assetId,
              layerType: LayerType.THEMATIC,
              mapConfig: target.mapConfig,
            })
          );
          dispatch(setIsExpanded(true));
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
        dispatch(setIsExpanded(true));
      }
    },
    [dispatch, selectedLayers]
  );

  const zoomToLayer = useCallback(
    (target: ZoomTarget) => {
      ensureVisible(target);

      if (target.layerType === LayerType.THEMATIC) {
        dispatch(
          requestZoomToLayer({
            id: buildZoomId(target.mapConfig.id),
            layerType: LayerType.THEMATIC,
            bounds: target.mapConfig.bounds,
          })
        );
        return;
      }

      if (target.layerType === LayerType.VECTOR) {
        const metadata = target.assetId ? vectorLayersMetadata[target.assetId] : null;
        dispatch(
          requestZoomToLayer({
            id: buildZoomId(target.assetId || target.name),
            layerType: target.layerType,
            assetId: target.assetId,
            name: target.name,
            bounds: metadata?.[0]?.bounds,
          })
        );
        return;
      }

      // RASTER: pre-resolve bounds from React Query cache if the layer is already loaded.
      // If cached, zoom is immediate (no async getRasterAccess in useMapZoom needed).
      // If not cached, useMapZoom handles the async fetch as a fallback.
      const cachedAccess = target.assetId
        ? queryClient.getQueryData<RasterAccess>(["raster", target.assetId, sessionId])
        : null;

      dispatch(
        requestZoomToLayer({
          id: buildZoomId(target.assetId || target.name),
          layerType: target.layerType,
          assetId: target.assetId,
          name: target.name,
          bounds: cachedAccess?.metadata?.wgs84_bounds,
        })
      );
    },
    [dispatch, ensureVisible, queryClient, sessionId, vectorLayersMetadata]
  );

  return { zoomToLayer };
};
