import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useMap } from "@vis.gl/react-maplibre";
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
  if (!raw) return null;
  const arr = typeof raw === "string" ? raw.split(",").map(Number) : raw;
  if (Array.isArray(arr) && arr.length === 4 && arr.every(Number.isFinite)) {
    return [[arr[0], arr[1]], [arr[2], arr[3]]];
  }
  return null;
};

export const useMapZoom = () => {
  const { current: map } = useMap();
  const dispatch = useDispatch();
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
        // Wait for style initialization or drawer expansion
        map.once("styledata", doFit);
        map.once("load", doFit);
        map.once("resize", doFit);
        setTimeout(doFit, 500); // Absolute safety fallback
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
    if (zoomRequest.layerType === LayerType.VECTOR && (zoomRequest.assetId || zoomRequest.name)) {
      // 🔹 FIX: Prefer bounds from the request (pre-resolved by useZoomToLayer)
      const fastBounds = parseBounds(zoomRequest.bounds);
      if (fastBounds) {
        fitBounds(fastBounds);
        return;
      }

      const assetId = zoomRequest.assetId || zoomRequest.name!;
      const meta = vectorLayersMetadata[assetId];
      if (!meta) return; 
      
      const boundsArr = meta?.[0]?.bounds || meta?.[0]?.wgs84_bounds || meta?.[0]?.bbox;
      const bounds = parseBounds(boundsArr);
      
      if (!bounds) { 
        finish(); 
        return; 
      }

      fitBounds(bounds);
      return;
    }

    // ─── RASTER ─────────────────────────────────────────────────────────────
    if (zoomRequest.layerType === LayerType.RASTER && (zoomRequest.assetId || zoomRequest.name)) {
      const performRasterZoom = async () => {
        const fastBounds = parseBounds(zoomRequest.bounds);
        if (fastBounds) {
          fitBounds(fastBounds);
          return;
        }

        const handle = zoomRequest.assetId || zoomRequest.name!;
        const access = await getRasterAccess(handle);
        if (!access) { 
          finish(); 
          return; 
        }

        const wgs84 = parseBounds(access.metadata?.wgs84_bounds || access.metadata?.bounds);
        if (wgs84) { 
          fitBounds(wgs84); 
          return; 
        }

        if (access.metadata?.is_external) { 
          finish(); 
          return; 
        }

        const baseUrl = access.tileBaseUrl.replace(/\/$/, "");
        const buildUrl = (token: string) =>
          `${baseUrl}/cog/info.geojson?${new URLSearchParams({ token, crs: "EPSG:4326" })}`;

        let res = await fetch(buildUrl(access.token));
        if (res.status === 401 || res.status === 403) {
          const refreshed = await fetchRasterAccess(handle);
          if (refreshed) res = await fetch(buildUrl(refreshed.token));
        }
        if (res.ok) {
          const payload = await res.json();
          const bbox = parseBounds(payload?.bbox ?? payload?.properties?.bounds);
          if (bbox) {
            fitBounds(bbox);
            return;
          }
        }
        finish();
      };

      performRasterZoom();
    }
  }, [dispatch, fetchRasterAccess, getRasterAccess, map, vectorLayersMetadata, zoomRequest]);
};
