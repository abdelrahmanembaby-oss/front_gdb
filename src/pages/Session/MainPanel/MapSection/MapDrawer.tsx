import { config } from "@/config/config";
import { 
  setIsExpanded, 
  setSelectedLayers, 
  selectViewState, 
  setViewState 
} from "@/redux/slices/mapSlice";
import { NavigationControl, Map as ReactMap } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import { isMapboxURL, transformMapboxUrl } from "maplibregl-mapbox-request-transformer";
import React, { useCallback, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import BasemapToggle from "./BasemapToggle";
import RasterLayers from "./Layers/RasterLayers/RasterLayers";
import ThematicLayers from "./Layers/ThematicLayers/ThematicLayers";
import VectorLayers from "./Layers/VectorLayers/VectorLayers";
import Popup from "./Popup";
import MapEffects from "./MapEffects";
import SelectedFeatureLayer from "./SelectedFeatureLayer";
import { useMapClick } from "./hooks/useMapClick";

interface MapDrawerProps {
  isExpanded: boolean;
}

const MapDrawer = React.memo<MapDrawerProps>(({ isExpanded }) => {
  const dispatch = useDispatch();
  const { id: sessionId } = useParams<{ id: string }>();
  const persistedViewState = useSelector(selectViewState);

  const { popupInfo, selectedFeatures, handleFeatureClick, handleClosePopup } = useMapClick();

  // 🔹 Use persisted state if available, otherwise default to US center
  const initialViewState = useMemo(() => {
    if (persistedViewState) return persistedViewState;
    return { longitude: -98.5795, latitude: 39.8283, zoom: 3 };
  }, [persistedViewState]);

  // 🔹 Only update Redux when movement ends to avoid performance lag
  const handleMoveEnd = useCallback((evt: any) => {
    const vs = evt.viewState;
    dispatch(setViewState({
      longitude: vs.longitude,
      latitude: vs.latitude,
      zoom: vs.zoom,
      pitch: vs.pitch,
      bearing: vs.bearing
    }));
  }, [dispatch]);

  const transformRequest = useCallback((
    url: string,
    resourceType: maplibregl.ResourceType | undefined
  ) => {
    // 1. Mapbox Authentication
    if (isMapboxURL(url)) {
      return transformMapboxUrl(url, resourceType, config.mapboxApiKey);
    }

    // 2. External Tile Server (devvtiles or devrtiles or local dev)
    if (
      url.includes("devvtiles.griidai.com") || 
      url.includes("devrtiles.griidai.com") ||
      url.includes("localhost:8002")
    ) {
      const apiKey = sessionStorage.getItem("ext_tile_key");
      if (apiKey) {
        return {
          url,
          headers: { "x-api-key": apiKey }
        };
      }
    }

    // 3. Internal API Authentication
    if (url.includes(config.apiBaseUrl) || url.startsWith('/api/v1/')) {
      const token = localStorage.getItem("access_token");
      if (token) {
        return {
          url,
          headers: { 'Authorization': `Bearer ${token}` }
        };
      }
    }

    return { url };
  }, []);

  const handleMapError = useCallback((evt: any) => {
    console.error('[MapLibre Error]', evt.error);
  }, []);

  const mapStyle = useMemo(() => ({ width: "100%", height: "100%" }), []);

  return (
    <div className="relative w-full h-full">
      <ReactMap
        initialViewState={initialViewState}
        onMoveEnd={handleMoveEnd}
        style={mapStyle}
        mapStyle="mapbox://styles/mapbox/streets-v12"
        onClick={handleFeatureClick}
        validateStyle={false}
        transformRequest={transformRequest}
        onError={handleMapError}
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

    </div>
  );
});

MapDrawer.displayName = "MapDrawer";

export default MapDrawer;
