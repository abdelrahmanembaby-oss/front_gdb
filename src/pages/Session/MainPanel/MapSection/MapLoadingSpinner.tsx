import React, { useState, useCallback, useEffect, useRef } from "react";
import { Spinner } from "@heroui/react";
import { useIsFetching } from "@tanstack/react-query";
import TileServiceWarmupMonitor from "./TileServiceWarmupMonitor";

interface MapLoadingSpinnerProps {
  isExpanded: boolean;
  hasTileLayers: boolean;
}

/**
 * 🚀 High-performance Loading Overlay for the Map.
 * 
 * This component handles its own internal loading state to prevent the entire 
 * MapDrawer (and its expensive ReactMap + Layers tree) from re-rendering 
 * every time a tile starts or stops loading.
 */
const MapLoadingSpinner: React.FC<MapLoadingSpinnerProps> = ({ 
  isExpanded, 
  hasTileLayers 
}) => {
  const [showTileActivity, setShowTileActivity] = useState(false);
  
  // Detect in-flight access-token and stats fetches — these happen BEFORE
  // MapLibre even has a tile URL, so dataloading never fires during this phase.
  const isTileAccessFetching = useIsFetching({
    predicate: (query) => {
      const key = query.queryKey[0] as string;
      return key === "raster" || key === "vector-tile-source" || key === "tile-statistics";
    },
  }) > 0;

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const handleTileLoadingChange = useCallback((isLoading: boolean) => {
    // Wrap in requestAnimationFrame to defer state update until after current render cycle.
    // This avoids "Cannot update a component while rendering a different component"
    // warnings triggered by synchronous MapLibre events (dataloading) during render.
    requestAnimationFrame(() => {
      if (isMountedRef.current) {
        setShowTileActivity(isLoading);
      }
    });
  }, []);

  // Reset activity when map is hidden or has no layers
  useEffect(() => {
    if (!isExpanded || !hasTileLayers) {
      setShowTileActivity(false);
    }
  }, [isExpanded, hasTileLayers]);

  const spinnerVisible = showTileActivity || (isExpanded && hasTileLayers && isTileAccessFetching);

  if (!spinnerVisible) return (
     <TileServiceWarmupMonitor
        isActive={isExpanded && hasTileLayers}
        onLoadingChange={handleTileLoadingChange}
      />
  );

  return (
    <>
      <TileServiceWarmupMonitor
        isActive={isExpanded && hasTileLayers}
        onLoadingChange={handleTileLoadingChange}
      />
      <div className="absolute left-4 top-4 z-10 flex flex-col gap-2 pointer-events-none">
        <div className="flex items-center rounded-full bg-white/80 px-2 py-1 shadow-sm border border-gray-200">
          <Spinner size="sm" className="scale-75" />
        </div>
      </div>
    </>
  );
};

export default React.memo(MapLoadingSpinner);
