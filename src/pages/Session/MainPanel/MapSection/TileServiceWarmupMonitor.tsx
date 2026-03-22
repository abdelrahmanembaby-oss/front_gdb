import React, { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import { useDispatch, useSelector } from "react-redux";
import {
  selectTileServicesWarmed,
  selectVectorLayers,
  selectRasterLayers,
  setTileServiceWarmed,
} from "@/redux/slices/mapSlice";

const WARMUP_TIMEOUT_MS = 30_000;

/**
 * Listens to MapLibre tile-load events to detect when the Cloud Run tile
 * services have warmed up after a cold start. Dispatches setTileServiceWarmed
 * so MapDrawer can hide the "Connecting…" banners.
 *
 * Must live inside <ReactMap> to access the map instance via useMap().
 */
const TileServiceWarmupMonitor: React.FC = () => {
  const { current: map } = useMap();
  const dispatch = useDispatch();
  const warmed = useSelector(selectTileServicesWarmed);
  const vectorLayers = useSelector(selectVectorLayers);
  const rasterLayers = useSelector(selectRasterLayers);

  // Refs so event handlers always see current values without stale closure.
  const vectorWarmedRef = useRef(warmed.vector);
  const rasterWarmedRef = useRef(warmed.raster);

  // Timeout handles — cleared when tiles arrive before the deadline.
  const vectorTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rasterTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Start per-service timeouts when layers are first added.
  useEffect(() => {
    if (vectorLayers.length > 0 && !vectorWarmedRef.current && !vectorTimeoutRef.current) {
      vectorTimeoutRef.current = setTimeout(() => {
        if (!vectorWarmedRef.current) {
          vectorWarmedRef.current = true;
          dispatch(setTileServiceWarmed("vector"));
        }
      }, WARMUP_TIMEOUT_MS);
    }
    if (rasterLayers.length > 0 && !rasterWarmedRef.current && !rasterTimeoutRef.current) {
      rasterTimeoutRef.current = setTimeout(() => {
        if (!rasterWarmedRef.current) {
          rasterWarmedRef.current = true;
          dispatch(setTileServiceWarmed("raster"));
        }
      }, WARMUP_TIMEOUT_MS);
    }
  }, [vectorLayers.length, rasterLayers.length, dispatch]);

  // Listen to MapLibre sourcedata events to detect first successful source load.
  useEffect(() => {
    if (!map) return;

    const onSourceData = (e: any) => {
      if (!e.isSourceLoaded || !e.sourceId) return;

      const source = map.getSource(e.sourceId);
      if (!source) return;
      const sourceType = (source as any).type;

      if (sourceType === "vector" && !vectorWarmedRef.current) {
        vectorWarmedRef.current = true;
        if (vectorTimeoutRef.current) {
          clearTimeout(vectorTimeoutRef.current);
          vectorTimeoutRef.current = null;
        }
        dispatch(setTileServiceWarmed("vector"));
      }

      if (sourceType === "raster" && !rasterWarmedRef.current) {
        rasterWarmedRef.current = true;
        if (rasterTimeoutRef.current) {
          clearTimeout(rasterTimeoutRef.current);
          rasterTimeoutRef.current = null;
        }
        dispatch(setTileServiceWarmed("raster"));
      }
    };

    map.on("sourcedata", onSourceData);
    return () => {
      map.off("sourcedata", onSourceData);
    };
  }, [map, dispatch]);

  // Cleanup timeouts on unmount.
  useEffect(() => {
    return () => {
      if (vectorTimeoutRef.current) clearTimeout(vectorTimeoutRef.current);
      if (rasterTimeoutRef.current) clearTimeout(rasterTimeoutRef.current);
    };
  }, []);

  return null;
};

export default TileServiceWarmupMonitor;
