import type { Map as LeafletMap } from "leaflet";
import { useEffect } from "react";
import { useMap } from "react-leaflet";

const InvalidateSize = () => {
  const map: LeafletMap = useMap();

  useEffect(() => {
    if (!map) return;

    // Immediately invalidate size
    map.invalidateSize({ debounceMoveend: true });

    // Observe container resizing
    const mapDiv = document.querySelector<HTMLElement>("#map-container");
    if (mapDiv) {
      const resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ debounceMoveend: true });
      });
      resizeObserver.observe(mapDiv);

      return () => {
        resizeObserver.disconnect();
      };
    }
  }, [map]);

  return null;
};

export default InvalidateSize;
