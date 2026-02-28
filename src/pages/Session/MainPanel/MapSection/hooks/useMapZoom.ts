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
    const fitBounds = (bounds: maplibregl.LngLatBoundsLike) =>
      map.fitBounds(bounds, { padding: 40, duration: 500 });

    // ─── THEMATIC ───────────────────────────────────────────────────────────
    if (zoomRequest.layerType === LayerType.THEMATIC) {
      const bounds = parseBounds(zoomRequest.bounds);
      if (map.loaded()) {
        if (bounds) fitBounds(bounds);
        finish();
      } else {
        map.once("load", () => {
          if (bounds) fitBounds(bounds);
          finish();
        });
      }
      return;
    }

    // ─── VECTOR ─────────────────────────────────────────────────────────────
    // Bounds come from Redux metadata (populated by useVectorTileSource after
    // the access endpoint returns). If metadata isn't in Redux yet (layer still
    // loading), we bail here — this effect re-runs automatically when
    // vectorLayersMetadata updates, at which point bounds will be available.
    // No map.getSource() polling, no setTimeout loops.
    if (zoomRequest.layerType === LayerType.VECTOR && (zoomRequest.assetId || zoomRequest.name)) {
      const assetId = zoomRequest.assetId || zoomRequest.name!;
      const meta = vectorLayersMetadata[assetId];
      if (!meta) return; // metadata not fetched yet — effect re-runs when it arrives
      const bounds = parseBounds(meta?.[0]?.bounds);
      if (!bounds) { finish(); return; } // metadata loaded but no bounds — clear and give up

      if (map.loaded()) {
        fitBounds(bounds);
        finish();
      } else {
        map.once("load", () => { fitBounds(bounds); finish(); });
      }
      return;
    }

    // ─── RASTER ─────────────────────────────────────────────────────────────
    if (zoomRequest.layerType === LayerType.RASTER && (zoomRequest.assetId || zoomRequest.name)) {
      const performRasterZoom = async () => {
        if (!map.loaded()) {
          await new Promise<void>((resolve) => map.once("load", resolve));
        }

        // Fast path: bounds already pre-resolved in the zoom request from cache
        const fastBounds = parseBounds(zoomRequest.bounds);
        if (fastBounds) {
          fitBounds(fastBounds);
          finish();
          return;
        }

        // Cache-first: getRasterAccess checks React Query cache before fetching
        const handle = zoomRequest.assetId || zoomRequest.name!;
        const access = await getRasterAccess(handle);
        if (!access) { finish(); return; }

        const wgs84 = parseBounds(access.metadata?.wgs84_bounds);
        if (wgs84) { fitBounds(wgs84); finish(); return; }

        // External layers without wgs84_bounds — no bounds available
        if (access.metadata?.is_external) { finish(); return; }

        // Last resort for internal COGs: /cog/info.geojson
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
          if (bbox) fitBounds(bbox);
        }
        finish();
      };

      performRasterZoom();
    }
  }, [dispatch, fetchRasterAccess, getRasterAccess, map, vectorLayersMetadata, zoomRequest]);
};
