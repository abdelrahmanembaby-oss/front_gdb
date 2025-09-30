import { Map, NavigationControl, ScaleControl } from "@vis.gl/react-maplibre";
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
      style={{ width: "100%", height: "100%" }}
      mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
    >
      {/* Default map controls */}
      <NavigationControl position="top-right" />
      <ScaleControl position="bottom-left" />
    </Map>
  );
};

export default MapDrawer;
