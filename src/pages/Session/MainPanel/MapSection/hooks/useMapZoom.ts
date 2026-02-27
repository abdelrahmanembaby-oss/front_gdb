import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useMap } from "@vis.gl/react-maplibre";
import { selectZoomRequest, clearZoomRequest } from "@/redux/slices/mapSlice";
import { useRasterTileAccess } from "@/hooks/useRasterTileAccess";
import { useParams } from "react-router-dom";
import maplibregl from "maplibre-gl";
import { LayerType } from "@/constants/layerTypes";

export const useMapZoom = () => {
  const { current: map } = useMap();
  const dispatch = useDispatch();
  const zoomRequest = useSelector(selectZoomRequest);
  const { id: sessionId } = useParams<{ id: string }>();
  const { fetchRasterAccess, getRasterAccess } = useRasterTileAccess(sessionId);

  useEffect(() => {
    if (!zoomRequest || !map) return;
    const requestId = zoomRequest.id;

    const finish = () => {
      dispatch(clearZoomRequest(requestId));
    };

    const performZoom = async () => {
      // 🔹 Industrial Fix: Wait for map readiness
      // If map style is not loaded, wait for the 'load' event
      if (!map.loaded()) {
        await new Promise((resolve) => map.once("load", resolve));
      }

      // 🚀 Industrial Fix: If the map just expanded, wait for transition
      // so fitBounds calculates against the correct container size.
      await new Promise(resolve => setTimeout(resolve, 250));

      const fitBounds = (bounds: maplibregl.LngLatBoundsLike) => {
        // Final safety check: ensuring map object still exists after async waits
        if (!map) return;
        map.fitBounds(bounds, { padding: 40, duration: 500 });
      };

      if (zoomRequest.layerType === LayerType.THEMATIC) {
        if (zoomRequest.bounds) {
          fitBounds(zoomRequest.bounds);
        }
        finish();
        return;
      }

      if (zoomRequest.layerType === LayerType.RASTER && (zoomRequest.assetId || zoomRequest.name)) {
        const handle = zoomRequest.assetId || zoomRequest.name!;
        const access = await getRasterAccess(handle);
        if (!access) {
          finish();
          return;
        }

        const metadataBounds = access.metadata?.wgs84_bounds;
        if (Array.isArray(metadataBounds) && metadataBounds.length === 4) {
          fitBounds([
            [metadataBounds[0], metadataBounds[1]],
            [metadataBounds[2], metadataBounds[3]],
          ]);
          finish();
          return;
        }

        const isExternal = !!access.metadata?.is_external;
        if (isExternal) {
          finish();
          return;
        }

        const baseUrl = access.tileBaseUrl.replace(/\/$/, "");
        const buildUrl = (token: string) =>
          `${baseUrl}/cog/info.geojson?${new URLSearchParams({
            token,
            crs: "EPSG:4326",
          }).toString()}`;
        let res = await fetch(buildUrl(access.token));
        if (res.status === 401 || res.status === 403) {
          const refreshed = await fetchRasterAccess(handle);
          if (refreshed) {
            res = await fetch(buildUrl(refreshed.token));
          }
        }
        if (!res.ok) {
          finish();
          return;
        }
        const payload = await res.json();
        const bbox = payload?.bbox ?? payload?.properties?.bounds;
        if (Array.isArray(bbox) && bbox.length === 4) {
          fitBounds([
            [bbox[0], bbox[1]],
            [bbox[2], bbox[3]],
          ]);
        }
        finish();
        return;
      }

      if (zoomRequest.layerType === LayerType.VECTOR && (zoomRequest.assetId || zoomRequest.name)) {
        const sourceId = zoomRequest.assetId || zoomRequest.name!;

        if (zoomRequest.bounds) {
          let b = zoomRequest.bounds;
          if (typeof b === "string") {
            b = b.split(",").map(Number);
          }
          if (Array.isArray(b) && b.length === 4) {
            fitBounds([
              [b[0], b[1]],
              [b[2], b[3]],
            ]);
            finish();
            return;
          }
        }

        let attempts = 0;
        const maxAttempts = 12;

        const tryFit = () => {
          const src: any = map.getSource(sourceId);
          const bounds = src?.tileBounds?.bounds ?? src?.tileBounds;
          if (bounds) {
            if (typeof bounds.toArray === "function") {
              fitBounds(bounds.toArray());
            } else if (Array.isArray(bounds) && bounds.length === 4) {
              fitBounds([
                [bounds[0], bounds[1]],
                [bounds[2], bounds[3]],
              ]);
            }
            finish();
            return;
          }

          attempts += 1;
          if (attempts > maxAttempts) {
            finish();
            return;
          }
          setTimeout(tryFit, 250);
        };

        tryFit();
      }
    };

    performZoom();
  }, [dispatch, fetchRasterAccess, getRasterAccess, map, zoomRequest]);
};
