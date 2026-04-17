import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useMap } from "@vis.gl/react-maplibre";
import { useQueryClient } from "@tanstack/react-query";
import {
  selectZoomRequest,
  clearZoomRequest,
  selectVectorLayersMetadata,
} from "@/redux/slices/mapSlice";
import { useRasterTileAccess } from "@/hooks/useRasterTileAccess";
import { useParams } from "react-router-dom";
import maplibregl from "maplibre-gl";
import { LayerType } from "@/constants/layerTypes";

/** Normalises raw bounds → MapLibre LngLatBoundsLike, or null.
 *  Accepts:
 *   - flat [w, s, e, n]  (vector/raster metadata format)
 *   - nested [[w,s],[e,n]]  (MapConfig.bounds format)
 *   - comma string "w,s,e,n"
 */
const parseBounds = (raw: any): maplibregl.LngLatBoundsLike | null => {
  if (!raw) return null;

  // Nested [[w,s],[e,n]] — already MapLibre format, just clamp latitudes
  if (
    Array.isArray(raw) &&
    raw.length === 2 &&
    Array.isArray(raw[0]) &&
    Array.isArray(raw[1]) &&
    raw[0].length === 2 &&
    raw[1].length === 2
  ) {
    const [[w, s], [e, n]] = raw as [[number, number], [number, number]];
    if ([w, s, e, n].every(Number.isFinite)) {
      const minLat = Math.max(s, -90);
      const maxLat = Math.min(n, 90);
      if (minLat > maxLat) return null;
      return [[w, minLat], [e, maxLat]];
    }
  }

  // Flat [w, s, e, n] or comma-separated string
  const arr = typeof raw === "string" ? raw.split(",").map(Number) : raw;
  if (Array.isArray(arr) && arr.length === 4 && arr.every(Number.isFinite)) {
    const minLat = Math.max(arr[1], -90);
    const maxLat = Math.min(arr[3], 90);
    if (minLat > maxLat) return null;
    return [[arr[0], minLat], [arr[2], maxLat]];
  }

  return null;
};
export const useMapZoom = () => {
  const { current: map } = useMap();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const zoomRequest = useSelector(selectZoomRequest);
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);
  const { id: sessionId } = useParams<{ id: string }>();
  const { fetchRasterAccess, getRasterAccess } = useRasterTileAccess(sessionId);

  useEffect(() => {
    if (!zoomRequest || !map) return;

    const requestId = zoomRequest.id;
    const finish = () => dispatch(clearZoomRequest(requestId));

    const fitBounds = (bounds: maplibregl.LngLatBoundsLike) => {
      let fired = false;
      const doFit = () => {
        if (fired) return;
        fired = true;
        map.fitBounds(bounds, { padding: 40, duration: 500 });
        finish();
      };
      
      const c = map.getContainer();
      const ready = map.isStyleLoaded() && c.clientWidth > 0 && c.clientHeight > 0;

      if (ready) {
        doFit();
      } else {
        map.once("styledata", doFit);
        map.once("load", doFit);
        map.once("resize", doFit);
        setTimeout(doFit, 500); 
      }
    };

    // ─── THEMATIC ───────────────────────────────────────────────────────────
    if (zoomRequest.layerType === LayerType.THEMATIC) {
      const rb = parseBounds(zoomRequest.bounds);
      if (rb) {
        fitBounds(rb);
        return;
      }

      const assetId = zoomRequest.assetId || zoomRequest.name;
      if (!assetId) {
        finish();
        return;
      }

      const meta = vectorLayersMetadata[assetId];
      if (!meta) return;

      const m0 = meta[0];
      const boundsArr =
        m0?.bounds_wgs84 ||
        m0?.wgs84_bounds ||
        m0?.bounds ||
        m0?.bbox ||
        m0?.layers?.[0]?.bounds_wgs84 ||
        m0?.layers?.[0]?.bounds;
      const bounds = parseBounds(boundsArr);
      if (bounds) fitBounds(bounds);
      else finish();
      return;
    }

    // ─── VECTOR ─────────────────────────────────────────────────────────────
    if (zoomRequest.layerType === LayerType.VECTOR) {
      // 1. Request Path: Bounds are in the request payload
      const rb = parseBounds(zoomRequest.bounds);
      if (rb) { 
        fitBounds(rb); 
        return; 
      }

      const assetId = zoomRequest.assetId || zoomRequest.name;
      if (!assetId) { 
        finish(); 
        return; 
      }

      // 2. Slow Path: Metadata lookup in Redux
      const meta = vectorLayersMetadata[assetId];
      if (!meta) return; // Wait for Redux update

      const m0 = meta[0];

      // 🔹 Robust Fallback: check all possible bounds locations
      const b_top = m0?.bounds;
      const b_wgs = m0?.bounds_wgs84 || m0?.wgs84_bounds;
      const b_bbox = m0?.bbox;
      const b_layer_top = m0?.layers?.[0]?.bounds;
      const b_layer_wgs = m0?.layers?.[0]?.bounds_wgs84;

      const boundsArr = b_wgs || b_top || b_bbox || b_layer_top || b_layer_wgs;
      const bounds = parseBounds(boundsArr);
      
      if (bounds) {
        fitBounds(bounds);
      } else {
        finish(); 
      }
      return;
    }

    // ─── RASTER ─────────────────────────────────────────────────────────────
    if (zoomRequest.layerType === LayerType.RASTER) {
      const performRasterZoom = async () => {
        const rb = parseBounds(zoomRequest.bounds);
        if (rb) { fitBounds(rb); return; }

        const handle = zoomRequest.assetId || zoomRequest.name;
        if (!handle) { finish(); return; }

        const access = await getRasterAccess(handle);
        if (!access) { finish(); return; }

        // Use the consolidated bounds from the backend metadata
        const bounds = parseBounds(access.metadata?.bounds_wgs84 || access.metadata?.bounds || access.metadata?.wgs84_bounds);
        if (bounds) {
          fitBounds(bounds);
          return;
        }

        finish();
      };

      performRasterZoom();
    }
  }, [dispatch, fetchRasterAccess, getRasterAccess, map, vectorLayersMetadata, zoomRequest, queryClient, sessionId]);
};
