import React, { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";

const SHOW_DELAY_MS = 180;
const MIN_VISIBLE_MS = 250;

interface TileServiceWarmupMonitorProps {
  isActive: boolean;
  onLoadingChange: (isLoading: boolean) => void;
  showDelayMs?: number;
  minVisibleMs?: number;
}

const TileServiceWarmupMonitor: React.FC<TileServiceWarmupMonitorProps> = ({
  isActive,
  onLoadingChange,
  showDelayMs = SHOW_DELAY_MS,
  minVisibleMs = MIN_VISIBLE_MS,
}) => {
  const { current: map } = useMap();
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleSinceRef = useRef<number | null>(null);
  const isVisibleRef = useRef(false);

  useEffect(() => {
    if (!map || !isActive) {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      showTimerRef.current = null;
      hideTimerRef.current = null;
      visibleSinceRef.current = null;
      isVisibleRef.current = false;
      onLoadingChange(false);
      return;
    }

    const show = () => {
      if (isVisibleRef.current) return;
      isVisibleRef.current = true;
      visibleSinceRef.current = Date.now();
      onLoadingChange(true);
    };

    const hide = () => {
      if (!isVisibleRef.current) {
        onLoadingChange(false);
        return;
      }
      isVisibleRef.current = false;
      visibleSinceRef.current = null;
      onLoadingChange(false);
    };

    const beginLoading = () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (isVisibleRef.current || showTimerRef.current) return;
      showTimerRef.current = setTimeout(() => {
        showTimerRef.current = null;
        show();
      }, showDelayMs);
    };

    const endLoading = () => {
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }

      const visibleFor = visibleSinceRef.current == null ? 0 : Date.now() - visibleSinceRef.current;
      const remaining = Math.max(0, minVisibleMs - visibleFor);

      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = setTimeout(() => {
        hideTimerRef.current = null;
        hide();
      }, remaining);
    };

    const onSourceDataLoading = (e: any) => {
      if (e?.dataType !== "source") return;
      beginLoading();
    };

    const onSourceData = (e: any) => {
      if (e?.dataType !== "source") return;
      if (map.areTilesLoaded()) endLoading();
    };

    const onIdle = () => {
      if (!map.areTilesLoaded()) return;
      endLoading();
    };

    map.on("sourcedataloading", onSourceDataLoading);
    map.on("sourcedata", onSourceData);
    map.on("idle", onIdle);

    // Defer the initial tile-state check by one animation frame.
    // This lets any newly-added <Source> components register with MapLibre
    // before we evaluate areTilesLoaded() — without the delay, the check runs
    // while the source is still in its token-fetch phase (VectorLayerWrapper
    // returns null), sees "no pending tiles", and deactivates too early,
    // missing the actual cold-boot tile fetch that follows.
    let rafId = requestAnimationFrame(() => {
      if (map.areTilesLoaded()) {
        hide();
      } else {
        beginLoading();
      }
    });

    return () => {
      cancelAnimationFrame(rafId);
      map.off("sourcedataloading", onSourceDataLoading);
      map.off("sourcedata", onSourceData);
      map.off("idle", onIdle);
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      showTimerRef.current = null;
      hideTimerRef.current = null;
    };
  }, [map, isActive, onLoadingChange, showDelayMs, minVisibleMs]);

  return null;
};

export default TileServiceWarmupMonitor;
