import { config } from "@/config/config";
import {
  selectViewState,
  setViewState,
  selectCurrentBasemapId,
  selectVectorLayers,
  selectRasterLayers,
  selectThematicLayers,
} from "@/redux/slices/mapSlice";
import { NavigationControl, Map as ReactMap } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { isMapboxURL, transformMapboxUrl } from "maplibregl-mapbox-request-transformer";
import { 
  isMapboxResource, 
  isKnownTileServer, 
  getAuthHeaderForUrl 
} from "@/utils/mapUrl";
import { Protocol } from "pmtiles";
import React, { useCallback, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import BasemapToggle from "./BasemapToggle";
import RasterLayers from "./Layers/RasterLayers/RasterLayers";
import ThematicLayers from "./Layers/ThematicLayers/ThematicLayers";
import VectorLayers from "./Layers/VectorLayers/VectorLayers";
import Popup from "./Popup";
import MapEffects from "./MapEffects";
import MapLoadingSpinner from "./MapLoadingSpinner";
import { useMapClick } from "./hooks/useMapClick";
import { useMapUsageTracker } from "@/hooks/useMapUsageTracker";
import { usePublicConfig } from "@/hooks/usePublicConfig";

interface MapDrawerProps {
  isExpanded: boolean;
}

const MapDrawer = React.memo<MapDrawerProps>(({ isExpanded }) => {
  const dispatch = useDispatch();
  const { id: sessionId } = useParams<{ id: string }>();
  
  // Register PMTiles protocol once on mount
  useEffect(() => {
    const protocol = new Protocol();
    try {
      maplibregl.addProtocol("pmtiles", protocol.tile);
    } catch (e) {
      console.warn("PMTiles protocol already registered");
    }
    return () => {
      try {
        maplibregl.removeProtocol("pmtiles");
      } catch (e) {
        // ignore
      }
    };
  }, []);
  
  // Selectors
  const persistedViewState = useSelector(selectViewState);
  const currentBasemapId = useSelector(selectCurrentBasemapId);
  const vectorLayers = useSelector(selectVectorLayers);
  const rasterLayers = useSelector(selectRasterLayers);
  const thematicLayers = useSelector(selectThematicLayers);

  // Computed state
  const hasTileLayers = vectorLayers.length > 0 || rasterLayers.length > 0 || thematicLayers.length > 0;
  
  // Hooks
  const { popupInfo, handleFeatureClick, handleClosePopup } = useMapClick();
  const { increment: trackUsage } = useMapUsageTracker(sessionId, currentBasemapId);
  const { data: publicConfig } = usePublicConfig();

  // Memoized Hosts for fast lookup in transformRequest
  const hosts = useMemo(() => ({
    vector: publicConfig?.vector_tile_server ? new URL(publicConfig.vector_tile_server).host : null,
    raster: publicConfig?.raster_tile_server ? new URL(publicConfig.raster_tile_server).host : null
  }), [publicConfig?.vector_tile_server, publicConfig?.raster_tile_server]);

  // Snapshot once on mount — initialViewState is only read by MapLibre on first render.
  const initialViewState = useMemo(
    () => persistedViewState ?? { longitude: -98.5795, latitude: 39.8283, zoom: 3 },
    []
  );

  const handleMoveEnd = useCallback((evt: any) => {
    // Only persist view state to Redux if the movement was triggered by an actual user interaction
    if (!evt.originalEvent && !evt.isUserLocationFlyTo) return;

    const vs = evt.viewState;
    dispatch(setViewState({
      longitude: vs.longitude,
      latitude: vs.latitude,
      zoom: vs.zoom,
      pitch: vs.pitch,
      bearing: vs.bearing,
    }));
  }, [dispatch]);

  const transformRequest = useCallback((
    url: string,
    resourceType: maplibregl.ResourceType | undefined
  ) => {
    // 1. Mapbox Handling (Fast string checks)
    if (isMapboxResource(url)) {
      if (resourceType === "Tile") trackUsage("MAPBOX_TILE");
      return isMapboxURL(url) 
        ? transformMapboxUrl(url, resourceType, config.mapboxApiKey)
        : { url };
    }

    // 2. Tile Usage Tracking & Authentication Injection (Non-Mapbox)
    let host: string | null = null;
    const isTile = resourceType === "Tile";

    // Detect if we need host parsing
    const needsHost = isTile || (!url.includes(config.apiBaseUrl) && !url.includes("/api/v1/"));

    if (needsHost) {
      try { host = new URL(url).host; } catch { /* ignore invalid URLs */ }
    }

    // Report Tile Usage
    if (isTile && host && isKnownTileServer(host, hosts.vector, hosts.raster)) {
      const isRaster = host === hosts.raster || url.toLowerCase().includes(".png");
      trackUsage(isRaster ? "RASTER_TILE" : "VECTOR_TILE");
    }

    // Authentication Injection
    const headers = getAuthHeaderForUrl(url, host);

    // DEV: Proxy devvtiles requests to avoid CORS
    if (config.appEnv === "development" && url.includes("devvtiles.griidai.com")) {
      url = url.replace("https://devvtiles.griidai.com", "/tiles-proxy");
    }

    return headers ? { url, headers } : { url };
  }, [trackUsage, hosts.vector, hosts.raster]);

  const handleMapError = useCallback((evt: any) => {
    if (evt.error) console.error("[MapLibre Error]", evt.error);
  }, []);

  const mapStyle = useMemo(() => ({ width: "100%", height: "100%" }), []);

  return (
    <div className="relative w-full h-full bg-slate-50">
      <ReactMap
        initialViewState={initialViewState}
        onMoveEnd={handleMoveEnd}
        style={mapStyle}
        mapStyle="https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
        onClick={handleFeatureClick}
        validateStyle={false}
        transformRequest={transformRequest}
        onError={handleMapError}
        trackResize={false}
        fadeDuration={100}
        maxTileCacheSize={200}
      >
        <MapEffects isExpanded={isExpanded} />
        <MapLoadingSpinner 
          isExpanded={isExpanded} 
          hasTileLayers={hasTileLayers} 
        />
        <NavigationControl position="top-right" />
        <BasemapToggle />
        <ThematicLayers />
        <VectorLayers />
        <RasterLayers />
        <Popup popupInfo={popupInfo} onClose={handleClosePopup} />
      </ReactMap>
    </div>
  );
});

MapDrawer.displayName = "MapDrawer";

export default MapDrawer;
