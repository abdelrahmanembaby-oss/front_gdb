import { FC, useEffect } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import { useDispatch, useSelector } from "react-redux";
import { useMapZoom } from "./hooks/useMapZoom";
import { useUserLocation } from "./hooks/useUserLocation";
import {
  selectHasInitialLocationZoom,
  selectZoomRequest,
  selectViewState,
  setHasInitialLocationZoom,
} from "@/redux/slices/mapSlice";

interface MapEffectsProps {
  isExpanded: boolean;
}

const USER_LOCATION_ZOOM = 9;
const USER_LOCATION_ANIMATION_MS = 1000;

const MapEffects: FC<MapEffectsProps> = ({ isExpanded }) => {
  const { current: map } = useMap();
  const dispatch = useDispatch();

  // 1. Passive Hooks
  useMapZoom();
  const userLocation = useUserLocation();

  // 2. Selectors for Priority Control
  const hasInitialZoomed = useSelector(selectHasInitialLocationZoom);
  const zoomRequest = useSelector(selectZoomRequest);
  const persistedViewState = useSelector(selectViewState);

  // 3. ResizeObserver — call map.resize() whenever the container changes size.
  // Handles drawer expand/collapse, window resize, and any layout changes.
  // trackResize={false} on the Map component disables MapLibre's own observer
  // so these don't double-fire.
  useEffect(() => {
    if (!map) return;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(() => map.resize(), 150);
    });
    observer.observe(map.getContainer());
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [map]);

  // 4. Centralized "Initial Fly-to" Effect
  useEffect(() => {
    // Rule 1: Only move if map is ready and drawer is expanded
    if (!map || !isExpanded) return;

    // Rule 2: Only run once per session
    if (hasInitialZoomed) return;

    // Rule 3: STOP if an explicit zoom request is already pending (Priority 1)
    if (zoomRequest) return;

    // Rule 4: STOP if we have a persisted ViewState — map already shows user's last position
    // BUT: Ignore the fallback center. If the persisted state is exactly the US default, 
    // it was likely a synthetic move-end during initialization and shouldn't block geolocation.
    if (persistedViewState) {
      const isFallback = 
        Math.abs(persistedViewState.longitude - (-98.5795)) < 0.001 &&
        Math.abs(persistedViewState.latitude - 39.8283) < 0.001;

      if (!isFallback) {
        dispatch(setHasInitialLocationZoom(true));
        return;
      }
    }

    // Rule 5: Fly to user location if detected (one-time welcome)
    if (userLocation) {
      const triggerFlyTo = () => {
        map.flyTo({
          center: [userLocation.lng, userLocation.lat],
          zoom: USER_LOCATION_ZOOM,
          duration: USER_LOCATION_ANIMATION_MS,
        }, { isUserLocationFlyTo: true });
        dispatch(setHasInitialLocationZoom(true));
      };

      if (map.loaded()) {
        triggerFlyTo();
      } else {
        map.once("load", triggerFlyTo);
      }
    }
  }, [map, isExpanded, userLocation, zoomRequest, persistedViewState, hasInitialZoomed, dispatch]);

  return null;
};

export default MapEffects;
