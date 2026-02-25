import { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import { useDispatch, useSelector } from "react-redux";
import { 
  setHasInitialLocationZoom 
} from "@/redux/slices/mapSlice";
import type { RootState } from "@/redux/store";
import { 
  selectLastManualZoomAt, 
  selectHasInitialLocationZoom 
} from "@/redux/slices/mapSlice";

const USER_LOCATION_ZOOM = 9;
const USER_LOCATION_ANIMATION_MS = 250;
const MANUAL_ZOOM_GRACE_PERIOD_MS = 2000;

export const useUserLocation = (isExpanded: boolean) => {
  const { current: map } = useMap();
  const dispatch = useDispatch();
  const lastManualZoomAt = useSelector(selectLastManualZoomAt);
  const hasInitialZoomed = useSelector(selectHasInitialLocationZoom);
  
  const didRequestLocationRef = useRef(false);
  const userLocationRef = useRef<{ lng: number; lat: number } | null>(null);

  // Helper to check if a manual zoom is currently taking priority
  const isManualZoomPriority = () => {
    return (Date.now() - lastManualZoomAt) < MANUAL_ZOOM_GRACE_PERIOD_MS;
  };

  useEffect(() => {
    if (didRequestLocationRef.current || hasInitialZoomed) return;
    didRequestLocationRef.current = true;

    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userLocationRef.current = {
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
        };

        if (map && isExpanded && !hasInitialZoomed && !isManualZoomPriority()) {
          map.flyTo({
            center: [pos.coords.longitude, pos.coords.latitude],
            zoom: USER_LOCATION_ZOOM,
            duration: USER_LOCATION_ANIMATION_MS,
          });
          dispatch(setHasInitialLocationZoom(true));
        }
      },
      (error) => {
        console.warn("Unable to get user location:", error);
      }
    );
  }, [map, isExpanded, lastManualZoomAt, hasInitialZoomed, dispatch]);

  useEffect(() => {
    if (
      !map ||
      !userLocationRef.current ||
      !isExpanded ||
      hasInitialZoomed ||
      isManualZoomPriority()
    ) {
      return;
    }

    map.flyTo({
      center: [userLocationRef.current.lng, userLocationRef.current.lat],
      zoom: USER_LOCATION_ZOOM,
      duration: USER_LOCATION_ANIMATION_MS,
    });
    dispatch(setHasInitialLocationZoom(true));
  }, [isExpanded, map, lastManualZoomAt, hasInitialZoomed, dispatch]);
};
