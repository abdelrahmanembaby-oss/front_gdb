import { LayerType } from "@/constants/layerTypes";
import { useTileServerUnavailable } from "@/hooks/useTileServerUnavailable";
import {
  removeLayer,
  removeLayerProgress,
  selectIsExpanded,
  selectRasterLayers,
} from "@/redux/slices/mapSlice";
import { getBasename } from "@/utils/files";
import { addToast } from "@heroui/react";
import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { useRasterLayerData } from "../../hooks/useRasterLayerData";
import RasterLayer from "./RasterLayer";

const RasterLayers = React.memo(() => {
  const dispatch = useDispatch();
  const isExpanded = useSelector(selectIsExpanded);
  const rasterLayers = useSelector(selectRasterLayers);
  const { id: sessionId } = useParams<{ id: string }>();
  const handleTileServerUnavailable = useTileServerUnavailable();

  const { rasterData } = useRasterLayerData({
    sessionId,
    rasterLayers,
    enabled: isExpanded,
    onError: (layer, err) => {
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
  });

  return (
    <>
      {rasterData.map((raster) => (
        <RasterLayer
          key={raster.assetId}
          name={raster.assetId} // Keep unique ID as key
          assetId={raster.assetId}
          token={raster.token}
          tileBaseUrl={raster.tileBaseUrl}
          metadata={raster.metadata}
        />
      ))}
    </>
  );
});

RasterLayers.displayName = "RasterLayers";

export default RasterLayers;
