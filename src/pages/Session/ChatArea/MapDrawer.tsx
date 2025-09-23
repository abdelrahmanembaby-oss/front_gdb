import { Map } from "@vis.gl/react-maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import React, { useEffect, useState } from "react";

interface MapDrawerProps {
  isExpanded: boolean;
}

const MapDrawer: React.FC<MapDrawerProps> = ({ isExpanded }) => {
  const [shouldRender, setShouldRender] = useState(isExpanded);

  useEffect(() => {
    if (isExpanded) {
      setShouldRender(true);
    } else {
      const timer = setTimeout(() => {
        setShouldRender(false);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isExpanded]);

  if (!shouldRender) return null;

  return (
    <Map
      initialViewState={{
        longitude: 0,
        latitude: 0,
        zoom: 2,
      }}
      style={{ zIndex: 40, width: "100%", height: "100%" }}
      mapStyle="https://demotiles.maplibre.org/style.json"
    />
  );
};

export default MapDrawer;
