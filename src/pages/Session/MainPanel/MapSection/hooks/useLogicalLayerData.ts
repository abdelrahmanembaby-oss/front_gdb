import { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import api from "@/axios/Axios";
import { useParams } from "react-router-dom";

/**
 * Fetches visibility for a logical (zero-materialization) layer and injects
 * _isVisible=true into MapLibre feature-state for each visible feature ID.
 *
 * Features NOT in the response default to hidden via the opacity expression
 * ["==", ["feature-state", "_isVisible"], true] in VectorLayer.
 */
export const useLogicalLayerData = (assetId: string, sourceLayer: string, metadata: any[]) => {
  const { current: map } = useMap();
  const { id: sessionId } = useParams<{ id: string }>();
  const abortRef = useRef<AbortController | null>(null);
  const visibilityCache = useRef<Record<string, boolean> | null>(null);

  useEffect(() => {
    if (!map || !assetId || !metadata || metadata.length === 0) return;
    if (!metadata[0].is_logical) return;

    const sourceId = assetId;
    const targetLayerId = sourceLayer;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // Re-inject cached visibility into feature-state (called after style reloads).
    // Chunked via requestAnimationFrame to avoid blocking the main thread on large datasets.
    const CHUNK = 1000;
    const injectFromCache = (data: Record<string, boolean>) => {
      if (!map.getSource(sourceId)) return;
      const fids = Object.keys(data);
      console.log(`[useLogicalLayerData] Injecting visibility for ${sourceId}. Total visible: ${fids.length}. Sample FIDs:`, fids.slice(0, 5));
      
      let i = 0;
      const injectChunk = () => {
        for (let end = Math.min(i + CHUNK, fids.length); i < end; i++) {
          const numericId = Number(fids[i]);
          if (isNaN(numericId)) {
            console.warn(`[useLogicalLayerData] Non-numeric FID: ${fids[i]}`);
            continue;
          }
          map.setFeatureState(
            { source: sourceId, sourceLayer: targetLayerId, id: numericId },
            { _isVisible: true }
          );
        }
        if (i < fids.length) requestAnimationFrame(injectChunk);
        else {
          console.log(`[useLogicalLayerData] Repaint triggered for ${sourceId}`);
          map.triggerRepaint();
        }
      };
      requestAnimationFrame(injectChunk);
    };

    const fetchAndInject = async () => {
      try {
        const response = await api.get(
          `/visualizations/asset/${assetId}/visibility`,
          { params: { session_id: sessionId }, signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        const { data } = response.data;
        if (!data || Object.keys(data).length === 0) return;

        visibilityCache.current = data;
        injectFromCache(data);
      } catch (err: any) {
        if (err?.name === "AbortError" || err?.code === "ERR_CANCELED") return;
        console.error(`[useLogicalLayerData] Failed to fetch visibility for ${assetId}:`, err);
      }
    };

    // Re-inject from cache on basemap/style switches — no API call.
    const onStyleLoad = () => {
      if (visibilityCache.current) {
        injectFromCache(visibilityCache.current);
      }
    };
    map.on("style.load", onStyleLoad);

    const tryInject = () => {
      if (controller.signal.aborted) return;

      if (!map.getSource(sourceId)) {
        const onSourceData = () => {
          if (map.getSource(sourceId)) {
            map.off("sourcedata", onSourceData);
            tryInject();
          }
        };
        map.on("sourcedata", onSourceData);
        controller.signal.addEventListener("abort", () =>
          map.off("sourcedata", onSourceData)
        );
        return;
      }

      if (map.isStyleLoaded()) {
        fetchAndInject();
      } else {
        map.once("idle", fetchAndInject);
      }
    };

    tryInject();

    return () => {
      abortRef.current?.abort();
      map.off("style.load", onStyleLoad);
    };
  }, [map, assetId, sourceLayer, metadata, sessionId]);
};
