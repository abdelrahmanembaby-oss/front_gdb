import { config } from "@/config/config";
import {
  selectLayerProgress,
  setIsExpanded,
  setSelectedLayers,
} from "@/redux/slices/mapSlice";
import { NavigationControl, Map as ReactMap } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import { isMapboxURL, transformMapboxUrl } from "maplibregl-mapbox-request-transformer";
import React, { useCallback, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import BasemapToggle from "./BasemapToggle";
import LayerProgressPill from "./LayerProgressPill";
import RasterLayers from "./Layers/RasterLayers/RasterLayers";
import ThematicLayers from "./Layers/ThematicLayers/ThematicLayers";
import VectorLayers from "./Layers/VectorLayers/VectorLayers";
import Legend from "./Legend";
import Popup from "./Popup";
import MapEffects from "./MapEffects";
import SelectedFeatureLayer from "./SelectedFeatureLayer";
import { useMapClick } from "./hooks/useMapClick";
import { usePMTiles } from "./hooks/usePMTiles";

interface MapDrawerProps {
  isExpanded: boolean;
}

const MapDrawer = React.memo<MapDrawerProps>(({ isExpanded }) => {
  const dispatch = useDispatch();
  const layerProgress = useSelector(selectLayerProgress);
  const { id: sessionId } = useParams<{ id: string }>();

  usePMTiles();
  const { popupInfo, selectedFeatures, handleFeatureClick, handleClosePopup } = useMapClick();

  useEffect(() => {
    dispatch(setSelectedLayers([]));
    dispatch(setIsExpanded(false));
  }, [sessionId, dispatch]);

  const transformRequest = useCallback((
    url: string,
    resourceType: maplibregl.ResourceType | undefined
  ) => {
    if (isMapboxURL(url)) {
      return transformMapboxUrl(url, resourceType, config.mapboxApiKey);
    }
    return { url };
  }, []);

  return (
    <div className="relative w-full h-full">
      {isExpanded && <LayerProgressPill layerProgress={layerProgress} />}

      <ReactMap
        initialViewState={{ longitude: -98.5795, latitude: 39.8283, zoom: 9 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="mapbox://styles/mapbox/streets-v12"
        onClick={handleFeatureClick}
        validateStyle={false}
        transformRequest={transformRequest}
      >
        <MapEffects isExpanded={isExpanded} />
        <NavigationControl position="top-right" />
        <BasemapToggle />
        <ThematicLayers />
        <VectorLayers />
        <SelectedFeatureLayer selectedFeatures={selectedFeatures} />
        <RasterLayers />
        <Popup popupInfo={popupInfo} onClose={handleClosePopup} />
      </ReactMap>

      <Legend />
    </div>
  );
});

MapDrawer.displayName = "MapDrawer";

export default MapDrawer;
