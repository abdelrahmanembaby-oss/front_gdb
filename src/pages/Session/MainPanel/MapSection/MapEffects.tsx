import { FC, useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import { useDispatch, useSelector } from "react-redux";
import { useMapZoom } from "./hooks/useMapZoom";
import { useUserLocation } from "./hooks/useUserLocation";
import { 
  selectHasInitialLocationZoom, 
  selectZoomRequest, 
  selectViewState,
  setHasInitialLocationZoom 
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

  // 3. Centralized "Initial Fly-to" Effect
  useEffect(() => {
    // 🔹 Industrial Priority Rules:
    // Rule 1: Only move if map is ready and drawer is expanded
    if (!map || !isExpanded) return;

    // Rule 2: Only move if we haven't already performed an initial zoom
    if (hasInitialZoomed) return;

    // Rule 3: STOP if an explicit zoom request is already pending (Priority 1)
    if (zoomRequest) return;

    // Rule 4: STOP if we have a persisted ViewState (Priority 2: User's last look)
    if (persistedViewState) {
      dispatch(setHasInitialLocationZoom(true));
      return;
    }

    // Rule 5: Fly to user location if detected (Priority 3: One-time welcome)
    if (userLocation) {
      const triggerFlyTo = () => {
        // 🚀 Industrial Fix: Small delay to ensure container transition has started
        // and dimensions are stable for the animation.
        setTimeout(() => {
          if (!map) return;
          console.log("[MapEffects] Performing one-time initial fly to user:", userLocation);
          map.flyTo({
            center: [userLocation.lng, userLocation.lat],
            zoom: USER_LOCATION_ZOOM,
            duration: USER_LOCATION_ANIMATION_MS,
          });
          dispatch(setHasInitialLocationZoom(true));
        }, 300);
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
