import { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";

const USER_LOCATION_ZOOM = 9;
const USER_LOCATION_ANIMATION_MS = 250;

export const useUserLocation = (isExpanded: boolean) => {
  const { current: map } = useMap();
  const didRequestLocationRef = useRef(false);
  const userLocationRef = useRef<{ lng: number; lat: number } | null>(null);
  const hasFlownToUserLocationRef = useRef(false);

  useEffect(() => {
    if (didRequestLocationRef.current) return;
    didRequestLocationRef.current = true;

    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userLocationRef.current = {
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
        };

        if (map && isExpanded && !hasFlownToUserLocationRef.current) {
          map.flyTo({
            center: [pos.coords.longitude, pos.coords.latitude],
            zoom: USER_LOCATION_ZOOM,
            duration: USER_LOCATION_ANIMATION_MS,
          });
          hasFlownToUserLocationRef.current = true;
        }
      },
      (error) => {
        console.warn("Unable to get user location:", error);
      }
    );
  }, [map, isExpanded]);

  useEffect(() => {
    if (
      !map ||
      !userLocationRef.current ||
      !isExpanded ||
      hasFlownToUserLocationRef.current
    ) {
      return;
    }

    map.flyTo({
      center: [userLocationRef.current.lng, userLocationRef.current.lat],
      zoom: USER_LOCATION_ZOOM,
      duration: USER_LOCATION_ANIMATION_MS,
    });
    hasFlownToUserLocationRef.current = true;
  }, [isExpanded, map]);
};
