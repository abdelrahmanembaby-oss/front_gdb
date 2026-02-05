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
import { usePMTiles } from "./hooks/usePMTiles";

interface MapDrawerProps {
  isExpanded: boolean;
}

const MapDrawer = React.memo<MapDrawerProps>(({ isExpanded }) => {
  const dispatch = useDispatch();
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

    // Add authentication for our own API requests (MVT tiles, etc.)
    if (url.includes(config.apiBaseUrl) || url.startsWith('/api/v1/')) {
      const token = localStorage.getItem("access_token");
      if (token) {
        return {
          url,
          headers: {
            'Authorization': `Bearer ${token}`
          }
        };
      }
    }

    return { url };
  }, []);

  const handleMapError = useCallback((evt: any) => {
    console.error('[MapLibre Error]', evt.error);
  }, []);

  const handleSourceData = useCallback((evt: any) => {
    if (evt.sourceId && evt.isSourceLoaded && evt.tile) {
      console.log('[MapLibre] Tile loaded:', evt.sourceId, evt.tile.tileID);
    }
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
        onSourceData={handleSourceData}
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
