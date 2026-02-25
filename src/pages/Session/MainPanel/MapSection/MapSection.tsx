import React from "react";
import Legend from "./Legend";
import ToggleMapButton from "./ToggleMapButton";

const MapDrawer = React.lazy(() => import("./MapDrawer"));

interface MapSectionProps {
  isMapExpanded: boolean;
  shouldRenderMap: boolean;
  mapHeight: number;
  isDragging: boolean;
  handleMouseDown: (e: React.MouseEvent) => void;
  toggleMap: () => void;
}

export const MapSection: React.FC<MapSectionProps> = ({
  isMapExpanded,
  shouldRenderMap,
  mapHeight,
  isDragging,
  handleMouseDown,
  toggleMap,
}) => {
  return (
    <>
      <ToggleMapButton isMapExpanded={isMapExpanded} toggleMap={toggleMap} />

      <div
        className="absolute top-0 left-0 right-0 z-20 bg-white shadow-lg border-b border-gray-200"
        style={{
          height: isMapExpanded ? `var(--map-panel-height, ${mapHeight}%)` : "0%",
          transition: isDragging ? "none" : "height 0.2s ease-in-out",
          overflow: "hidden",
          visibility: isMapExpanded || shouldRenderMap ? "visible" : "hidden",
        }}
      >
        {shouldRenderMap && (
          <React.Suspense
            fallback={<div className="w-full h-full bg-gray-100 animate-pulse" />}
          >
            <MapDrawer isExpanded={isMapExpanded} />
          </React.Suspense>
        )}
        
        {isMapExpanded && <Legend />}

        {isMapExpanded && (
          <div
            className={`z-30 absolute -bottom-2 left-0 right-0 h-4 cursor-ns-resize flex items-center justify-center group ${
              isDragging ? "bg-blue-300/30" : ""
            }`}
            onMouseDown={handleMouseDown}
          >
            <div className="w-12 h-1.5 bg-gray-300 rounded-full group-hover:bg-gray-500 transition-colors duration-200 shadow-sm"></div>
          </div>
        )}
      </div>
    </>
  );
};

export default MapSection;
