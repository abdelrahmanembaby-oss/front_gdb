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
export const useLogicalLayerData = (assetId: string, metadata: any[]) => {
  const { current: map } = useMap();
  const { id: sessionId } = useParams<{ id: string }>();
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!map || !assetId || !metadata || metadata.length === 0) return;
    if (!metadata[0].is_logical) return;

    const sourceId = assetId;
    const targetLayerId = metadata[0].layer_name || metadata[0].id || "default";

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const fetchAndInject = async () => {
      try {
        const response = await api.get(
          `/visualizations/asset/${assetId}/visibility`,
          { params: { session_id: sessionId }, signal: controller.signal }
        );

        if (controller.signal.aborted) return;

        const { data } = response.data;
        if (!data || Object.keys(data).length === 0) return;

        Object.keys(data).forEach((fid) => {
          const numericId = Number(fid);
          if (isNaN(numericId)) return;
          map.setFeatureState(
            { source: sourceId, sourceLayer: targetLayerId, id: numericId },
            { _isVisible: true }
          );
        });

        map.triggerRepaint();
      } catch (err: any) {
        if (err?.name === "AbortError" || err?.code === "ERR_CANCELED") return;
        console.error(`[useLogicalLayerData] Failed to fetch visibility for ${assetId}:`, err);
      }
    };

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
    };
  }, [map, assetId, metadata, sessionId]);
};
