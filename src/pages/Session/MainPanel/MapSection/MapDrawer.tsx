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
import React, { useCallback, useMemo, useRef, useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useIsFetching } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import BasemapToggle from "./BasemapToggle";
import RasterLayers from "./Layers/RasterLayers/RasterLayers";
import ThematicLayers from "./Layers/ThematicLayers/ThematicLayers";
import VectorLayers from "./Layers/VectorLayers/VectorLayers";
import Popup from "./Popup";
import MapEffects from "./MapEffects";
import TileServiceWarmupMonitor from "./TileServiceWarmupMonitor";
import { useMapClick } from "./hooks/useMapClick";
import { useMapUsageTracker } from "@/hooks/useMapUsageTracker";
import { usePublicConfig } from "@/hooks/usePublicConfig";
import { Spinner } from "@heroui/react";

interface MapDrawerProps {
  isExpanded: boolean;
}

const MapDrawer = React.memo<MapDrawerProps>(({ isExpanded }) => {
  const dispatch = useDispatch();
  const { id: sessionId } = useParams<{ id: string }>();
  const persistedViewState = useSelector(selectViewState);
  const currentBasemapId = useSelector(selectCurrentBasemapId);

  const vectorLayers = useSelector(selectVectorLayers);
  const rasterLayers = useSelector(selectRasterLayers);
  const thematicLayers = useSelector(selectThematicLayers);
  const hasTileLayers = vectorLayers.length > 0 || rasterLayers.length > 0 || thematicLayers.length > 0;
  const { popupInfo, handleFeatureClick, handleClosePopup } = useMapClick();
  const tracker = useMapUsageTracker(sessionId, currentBasemapId);
  const { data: publicConfig } = usePublicConfig();
  const [showTileActivity, setShowTileActivity] = useState(false);

  // Detect in-flight access-token and stats fetches — these happen BEFORE
  // MapLibre even has a tile URL, so dataloading never fires during this phase.
  const isTileAccessFetching = useIsFetching({
    predicate: (query) => {
      const key = query.queryKey[0] as string;
      return key === "raster" || key === "vector-tile-source" || key === "tile-statistics";
    },
  }) > 0;

  const spinnerVisible = showTileActivity || (isExpanded && hasTileLayers && isTileAccessFetching);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const handleTileLoadingChange = useCallback((isLoading: boolean) => {
    // Wrap in requestAnimationFrame to defer state update until after current render cycle.
    // This avoids "Cannot update a component while rendering a different component"
    // warnings triggered by synchronous MapLibre events (dataloading) during render.
    requestAnimationFrame(() => {
      if (isMountedRef.current) {
        setShowTileActivity(isLoading);
      }
    });
  }, []);

  useEffect(() => {
    if (isExpanded && hasTileLayers) return;
    setShowTileActivity(false);
  }, [isExpanded, hasTileLayers]);

  const vectorHost = useMemo(() => {
    try { return publicConfig?.vector_tile_server ? new URL(publicConfig.vector_tile_server).host : null; }
    catch { return null; }
  }, [publicConfig?.vector_tile_server]);

  const rasterHost = useMemo(() => {
    try { return publicConfig?.raster_tile_server ? new URL(publicConfig.raster_tile_server).host : null; }
    catch { return null; }
  }, [publicConfig?.raster_tile_server]);

  // Snapshot once on mount — initialViewState is only read by MapLibre on first render.
  // useRef prevents recomputing on every moveEnd (persistedViewState changes frequently).
  const initialViewState = useRef(
    persistedViewState ?? { longitude: -98.5795, latitude: 39.8283, zoom: 3 }
  ).current;

  const handleMoveEnd = useCallback((evt: any) => {
    // Only persist view state to Redux if the movement was triggered by an actual 
    // user interaction (mouse/touch/keyboard) OR the special user-location fly-to.
    // Programmatic moves (initial load or container resize) should NOT be persisted 
    // as they can prematurely set hasInitialLocationZoom and block the feature.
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
    // Recognize both mapbox:// protocol and mapbox.com domains
    const isMapbox = isMapboxURL(url) ||
      url.includes("api.mapbox.com") ||
      url.includes("tiles.mapbox.com");

    // 1. Mapbox Authentication & Usage Tracking
    if (isMapbox) {
      if (resourceType === "Tile") {
        tracker.increment("MAPBOX_TILE");
      }

      if (isMapboxURL(url)) {
        return transformMapboxUrl(url, resourceType, config.mapboxApiKey);
      }
      return { url };
    }

    // 2. External Tile Server — per-domain keys prevent vector/raster token collision
    const urlObj = new URL(url);
    const host = urlObj.host;

    if (
      host === vectorHost ||
      host === rasterHost ||
      host === "localhost:8002" ||
      host === "localhost:8000"
    ) {
      const isRasterTile = resourceType === "Tile" && url.toLowerCase().includes(".png");
      if (resourceType === "Tile") {
        const isRaster = host === rasterHost || isRasterTile;
        tracker.increment(isRaster ? "RASTER_TILE" : "VECTOR_TILE");
      }

      const apiKey = sessionStorage.getItem(`ext_tile_key_${host}`);
      if (apiKey) {
        return { url: urlObj.toString(), headers: { "x-api-key": apiKey } };
      }
    }

    // 3. Internal API Authentication
    if (url.includes(config.apiBaseUrl) || url.startsWith("/api/v1/")) {
      const token = localStorage.getItem("access_token");
      if (token) {
        return { url, headers: { Authorization: `Bearer ${token}` } };
      }
    }

    return { url };
  }, [tracker, vectorHost, rasterHost]);

  const handleMapError = useCallback((evt: any) => {
    if (evt.error) console.error("[MapLibre]", evt.error);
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
        // Disable MapLibre's built-in ResizeObserver — MapEffects attaches its own
        // ResizeObserver so the container and map stay in sync without double-firing.
        trackResize={false}
        // Faster tile fade-in (default 300ms feels sluggish on rapid layer toggles)
        fadeDuration={100}
        // Cap tile cache to avoid unbounded memory growth in long sessions
        maxTileCacheSize={200}
        // Disable MSAA antialiasing — no visual benefit for raster/vector tile maps,
        // meaningful GPU memory savings especially on high-DPI screens
        antialias={false}
      >
        <MapEffects isExpanded={isExpanded} />
        <TileServiceWarmupMonitor
          isActive={isExpanded && hasTileLayers}
          onLoadingChange={handleTileLoadingChange}
        />
        <NavigationControl position="top-right" />
        <BasemapToggle />
        <ThematicLayers />
        <VectorLayers />
        <RasterLayers />
        <Popup popupInfo={popupInfo} onClose={handleClosePopup} />
      </ReactMap>
      <div className="absolute left-4 top-4 z-10 flex flex-col gap-2">
        {spinnerVisible && (
          <div className="flex items-center rounded-full bg-white/80 px-2 py-1 shadow-sm border border-gray-200">
            <Spinner size="sm" className="scale-75" />
          </div>
        )}
      </div>
    </div>
  );
});

MapDrawer.displayName = "MapDrawer";

export default MapDrawer;
