import { FC } from "react";
import { useMapZoom } from "./hooks/useMapZoom";
import { useUserLocation } from "./hooks/useUserLocation";

interface MapEffectsProps {
  isExpanded: boolean;
}

const MapEffects: FC<MapEffectsProps> = ({ isExpanded }) => {
  useMapZoom();
  useUserLocation(isExpanded);
  return null;
};

export default MapEffects;
