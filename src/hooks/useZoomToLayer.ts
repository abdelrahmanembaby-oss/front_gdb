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
        const assetId = target.assetId || target.name;
        
        // Resolve logical parent if applicable for metadata lookup
        const file = (queryClient.getQueryData<{ files: any[] }>(["files", sessionId])?.files || [])
          .find(f => f.asset_id === target.assetId);
        
        const effectiveId = file?.metadata?.parent_asset_id || assetId;
        const metadata = vectorLayersMetadata[effectiveId];
        
        dispatch(
          requestZoomToLayer({
            id: buildZoomId(assetId),
            layerType: target.layerType,
            assetId: target.assetId,
            name: target.name,
            bounds: metadata?.[0]?.bounds || metadata?.[0]?.wgs84_bounds,
          })
        );
        return;
      }

      // RASTER: pre-resolve bounds from React Query cache if the layer is already loaded.
      const cachedAccess = target.assetId
        ? queryClient.getQueryData<RasterAccess>(["raster", target.assetId, sessionId])
        : null;
      
      dispatch(
        requestZoomToLayer({
          id: buildZoomId(target.assetId || target.name),
          layerType: target.layerType,
          assetId: target.assetId,
          name: target.name,
          bounds: cachedAccess?.metadata?.wgs84_bounds || cachedAccess?.metadata?.bounds,
        })
      );
    },
    [dispatch, ensureVisible, queryClient, sessionId, vectorLayersMetadata]
  );

  return { zoomToLayer };
};
