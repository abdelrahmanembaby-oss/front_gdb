import React, { useEffect } from "react";
import { useMap } from "@vis.gl/react-maplibre";

interface TileServiceWarmupMonitorProps {
  isActive: boolean;
  onLoadingChange: (isLoading: boolean) => void;
}

const TileServiceWarmupMonitor: React.FC<TileServiceWarmupMonitorProps> = ({
  isActive,
  onLoadingChange,
}) => {
  const { current: map } = useMap();

  useEffect(() => {
    if (!map || !isActive) {
      onLoadingChange(false);
      return;
    }

    const show = () => onLoadingChange(true);
    const hide = () => onLoadingChange(false);

    map.on("dataloading", show);
    map.on("idle", hide);

    // Show immediately when activated. Then after a short tick, check whether
    // the map is already fully settled — this gives React time to mount any new
    // Sources so areTilesLoaded() reflects the actual pending tile requests
    // rather than reporting "nothing pending" before the Sources exist.
    show();
    const settlementCheck = setTimeout(() => {
      if (map.loaded() && map.areTilesLoaded() && !map.isMoving()) hide();
    }, 150);

    return () => {
      clearTimeout(settlementCheck);
      map.off("dataloading", show);
      map.off("idle", hide);
      onLoadingChange(false);
    };
  }, [map, isActive, onLoadingChange]);

  return null;
};

export default TileServiceWarmupMonitor;
