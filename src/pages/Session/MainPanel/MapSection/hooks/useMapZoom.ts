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

/** Normalises raw bounds (string "w,s,e,n" or number[4]) → MapLibre format, or null. */
const parseBounds = (raw: any): maplibregl.LngLatBoundsLike | null => {
  if (!raw) {
    console.log("[useMapZoom] No raw bounds provided");
    return null;
  }
  const arr = typeof raw === "string" ? raw.split(",").map(Number) : raw;
  console.log("[useMapZoom] parseBounds incoming:", { raw, arr });
  if (Array.isArray(arr) && arr.length === 4 && arr.every(Number.isFinite)) {
    // 🔹 Strict Latitude Guard: Lat must be in [-90, 90] 🔹
    // arr[1] is miny (lat), arr[3] is maxy (lat)
    if (Math.abs(arr[1]) > 90 || Math.abs(arr[3]) > 90) {
      console.warn("[parseBounds] Rejected invalid latitude in bounds:", arr);
      return null;
    }
    return [[arr[0], arr[1]], [arr[2], arr[3]]];
  }
  console.log("[useMapZoom] parseBounds invalid format:", arr);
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
      const bounds = parseBounds(zoomRequest.bounds);
      if (bounds) fitBounds(bounds);
      else finish();
      return;
    }

    // ─── VECTOR ─────────────────────────────────────────────────────────────
    if (zoomRequest.layerType === LayerType.VECTOR) {
      console.log("[useMapZoom] Handling VECTOR zoom request:", zoomRequest);
      // 1. Request Path: Bounds are in the request payload
      const rb = parseBounds(zoomRequest.bounds);
      if (rb) { 
        console.log("[useMapZoom] Using bounds from request payload");
        fitBounds(rb); 
        return; 
      }

      const assetId = zoomRequest.assetId || zoomRequest.name;
      if (!assetId) { 
        console.log("[useMapZoom] No assetId in request, finishing");
        finish(); 
        return; 
      }

      // 2. Slow Path: Metadata lookup in Redux
      const meta = vectorLayersMetadata[assetId];
      console.log("[useMapZoom] Redux metadata for asset:", { assetId, meta });
      if (!meta) return; // Wait for Redux update

      const m0 = meta[0];

      // 🔹 Robust Fallback: check all possible bounds locations
      const b_top = m0?.bounds;
      const b_wgs = m0?.wgs84_bounds;
      const b_bbox = m0?.bbox;
      const b_layer_top = m0?.layers?.[0]?.bounds;
      const b_layer_wgs = m0?.layers?.[0]?.bounds_wgs84;

      const boundsArr = b_top || b_wgs || b_bbox || b_layer_top || b_layer_wgs;      console.log("[useMapZoom] Resolved bounds array:", { boundsArr, b_top, b_wgs, b_bbox, b_layer_wgs, b_layer_top });
      const bounds = parseBounds(boundsArr);
      
      if (bounds) {
        console.log("[useMapZoom] Fitting bounds:", bounds);
        fitBounds(bounds);
      } else {
        console.log("[useMapZoom] No valid bounds found, finishing");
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

        const bounds = parseBounds(access.metadata?.bounds || access.metadata?.wgs84_bounds);
        if (bounds) { fitBounds(bounds); return; }

        const baseUrl = access.tileBaseUrl.replace(/\/$/, "");
        const buildUrl = (token: string) =>
          `${baseUrl}/cog/info.geojson?${new URLSearchParams({ token, crs: "EPSG:4326" })}`;

        try {
          let res = await fetch(buildUrl(access.token));
          if (res.status === 401 || res.status === 403) {
            const refreshed = await fetchRasterAccess(handle);
            if (refreshed) res = await fetch(buildUrl(refreshed.token));
          }
          if (res.ok) {
            const payload = await res.json();
            const bbox = parseBounds(payload?.bbox ?? payload?.properties?.bounds);
            if (bbox) { fitBounds(bbox); return; }
          }
        } catch (e) { /* silent */ }
        finish();
      };

      performRasterZoom();
    }
  }, [dispatch, fetchRasterAccess, getRasterAccess, map, vectorLayersMetadata, zoomRequest, queryClient, sessionId]);
};
