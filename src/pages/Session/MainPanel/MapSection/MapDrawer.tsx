import { config } from "@/config/config";
import { setIsExpanded, setSelectedLayers } from "@/redux/slices/mapSlice";
import { NavigationControl, Map as ReactMap } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import { isMapboxURL, transformMapboxUrl } from "maplibregl-mapbox-request-transformer";
import React, { useCallback, useEffect } from "react";
import { useDispatch } from "react-redux";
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

  const { popupInfo, selectedFeatures, handleFeatureClick, handleClosePopup } = useMapClick();

  useEffect(() => {
    dispatch(setSelectedLayers([]));
    dispatch(setIsExpanded(false));
  }, [sessionId, dispatch]);

  const transformRequest = useCallback((
    url: string,
    resourceType: maplibregl.ResourceType | undefined
  ) => {
    // 1. Mapbox Authentication
    if (isMapboxURL(url)) {
      return transformMapboxUrl(url, resourceType, config.mapboxApiKey);
    }

    // 2. External Tile Server (devvtiles.griidai.com or Cloud Run Gateway)
    if (url.includes("devvtiles.griidai.com") || url.includes("rtiles-gateway-mlfmwq7mbq-ue.a.run.app")) {
      const apiKey = sessionStorage.getItem("ext_tile_key");
      if (apiKey) {
        return {
          url,
          headers: { "X-API-Key": apiKey }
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

  return (
    <div className="relative w-full h-full">
      <ReactMap
        initialViewState={{ longitude: -98.5795, latitude: 39.8283, zoom: 9 }}
        style={{ width: "100%", height: "100%" }}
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
