import { useEffect, useRef, useState } from "react";

export const useUserLocation = () => {
  const [location, setLocation] = useState<{ lng: number; lat: number } | null>(null);
  const didRequestRef = useRef(false);

  useEffect(() => {
    if (didRequestRef.current || !navigator.geolocation) return;
    didRequestRef.current = true;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
        });
      },
      (error) => {
        console.warn("[useUserLocation] Geolocation failed:", error);
      }
    );
  }, []);

  return location;
};
