import React from "react";
import { FiLoader } from "react-icons/fi";

export interface LayerProgress {
  [filename: string]: {
    isProcessing: boolean;
    progress: number | null;
    message: string;
  };
}

interface LayerProgressPillProps {
  layerProgress: LayerProgress;
}

const LayerProgressPill: React.FC<LayerProgressPillProps> = ({
  layerProgress,
}) => {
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

  return (
    <div className="bg-[#006fee] absolute top-4 right-4 z-10 backdrop-blur-sm shadow-sm rounded-full px-2 py-1 flex items-center gap-1 text-xs border border-gray-200">
      <FiLoader className="animate-spin text-white" size={12} />
      <span className="text-white">
        Processing rasters{avgProgress !== null ? ` (${avgProgress}%)` : ""}
      </span>
    </div>
  );
};

export default LayerProgressPill;
