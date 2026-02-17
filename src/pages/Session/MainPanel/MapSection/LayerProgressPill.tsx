import React from "react";
import { FiLoader } from "react-icons/fi";

export interface LayerProgress {
  [assetId: string]: {
    isProcessing: boolean;
    progress: number | null;
    message: string;
  };
}

interface LayerProgressPillProps {
  layerProgress: LayerProgress;
}

const LayerProgressPill: React.FC<LayerProgressPillProps> = ({ layerProgress }) => {
  const processingLayers = Object.entries(layerProgress).filter(
    ([, status]) => status.isProcessing
  );

  if (processingLayers.length === 0) return null;

  const total = processingLayers.reduce(
    (acc, [, status]) => acc + (status.progress ?? 0),
    0
  );
  const count = processingLayers.filter(
    ([, status]) => status.progress !== null
  ).length;
  const avgProgress = count > 0 ? Math.round(total / count) : null;

  // Determine layer type(s) from message content
  const activeMessages = processingLayers.map(([, s]) => s.message.toLowerCase());
  const hasRaster = activeMessages.some((m) => m.includes("cog") || m.includes("tif"));
  const hasVector = activeMessages.some((m) => m.includes("pbf") || m.includes("pmtiles") || m.includes("vector"));

  let label = "Processing layers";
  if (hasRaster && !hasVector) label = "Processing rasters";
  else if (hasVector && !hasRaster) label = "Processing vectors";
  else if (hasRaster && hasVector) label = "Processing raster + vector layers";

  return (
    <div className="absolute bottom-6 right-4 z-30 bg-blue-600/90 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2">
      <FiLoader className="animate-spin" />
      <span className="text-sm">
        {avgProgress !== null ? `${label} (${avgProgress}%)` : label}
      </span>
    </div>
  );
};

export default LayerProgressPill;
