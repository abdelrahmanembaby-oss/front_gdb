import React from "react";
import Legend from "./Legend";
import ToggleMapButton from "./ToggleMapButton";
import { useSelector } from "react-redux";
import { selectActivePanel } from "@/redux/slices/sessionSlice";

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
  const activePanel = useSelector(selectActivePanel);

  // Rightbar: 56px (sidebar) + 320px (panel if active)
  const rightOffset = activePanel ? 376 : 56;

  return (
    <>
      {/* 🚀 Button Wrapper: Handles width/offset but doesn't clip */}
      <div 
        className="absolute top-0 left-0 z-50 pointer-events-none"
        style={{ 
          right: `${rightOffset}px`, 
          height: '0px', 
          overflow: 'visible',
          transition: "right 0.2s ease-in-out" 
        }}
      >
        <div className="pointer-events-auto">
           <ToggleMapButton isMapExpanded={isMapExpanded} toggleMap={toggleMap} />
        </div>
      </div>

      <div
        className="absolute top-0 left-0 z-20 bg-white shadow-lg border-b border-gray-200"
        style={{
          right: `${rightOffset}px`,
          height: isMapExpanded ? `var(--map-panel-height, ${mapHeight}%)` : "0%",
          transition: isDragging ? "none" : "height 0.2s ease-in-out, right 0.2s ease-in-out",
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
            className="z-30 absolute bottom-0 left-0 right-0 h-1 cursor-ns-resize flex items-center justify-center group"
            onMouseDown={handleMouseDown}
          >
            {/* 🚀 Crisp 2px highlight bar during drag */}
            {isDragging && <div className="absolute inset-x-0 bottom-0 h-[2px] bg-blue-400/40" />}
            
            <div className="w-24 h-1.5 bg-gray-300 rounded-full group-hover:bg-gray-500 transition-colors duration-200 shadow-sm z-10"></div>
          </div>
        )}
      </div>
    </>
  );
};

export default MapSection;
