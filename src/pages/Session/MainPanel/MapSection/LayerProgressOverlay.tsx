import React from "react";
import { useSelector } from "react-redux";
import { selectLayerProgress } from "@/redux/slices/mapSlice";
import LayerProgressPill from "./LayerProgressPill";

interface LayerProgressOverlayProps {
  isExpanded: boolean;
}

const LayerProgressOverlay: React.FC<LayerProgressOverlayProps> = ({
  isExpanded,
}) => {
  const layerProgress = useSelector(selectLayerProgress);

  if (!isExpanded) return null;

  return <LayerProgressPill layerProgress={layerProgress} />;
};

export default LayerProgressOverlay;
