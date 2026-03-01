import { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import api from "@/axios/Axios";
import { useParams } from "react-router-dom";

/**
 * Fetches virtual column data for logical (zero-materialization) layers and
 * injects it into MapLibre feature-state so GPU opacity expressions can
 * hide/show features without re-tiling.
 *
 * The maplibre_filter stored on logical layers is an INCLUSION condition:
 * features where the filter evaluates to true are shown (opacity > 0).
 */
export const useLogicalLayerData = (assetId: string, metadata: any[]) => {
  const { current: map } = useMap();
  const { id: sessionId } = useParams<{ id: string }>();
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!map || !assetId || !metadata || metadata.length === 0) return;

    const layerMeta = metadata[0];
    if (!layerMeta.is_logical) return;

    // Collect columns to fetch: explicitly listed virtual_columns + any col referenced
    // as ["feature-state", col] in the stored filter (backend already uses feature-state
    // refs for virtual columns, so this is the reliable signal for what needs injection).
    const virtualCols: string[] = layerMeta.virtual_columns || [];
    const filterStr = JSON.stringify(layerMeta.maplibre_filter || "");
    const fsRegex = /\["feature-state",\s*"([^"]+)"\]/g;
    const cols = new Set<string>(virtualCols);
    let match;
    while ((match = fsRegex.exec(filterStr)) !== null) {
      cols.add(match[1]);
    }

    if (cols.size === 0) return;

    const sourceId = assetId;
    // Must match the source-layer used in VectorLayer.tsx
    const targetLayerId = layerMeta.layer_name || layerMeta.id || "default";

    // Cancel any in-flight requests from a previous run of this effect
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const fetchAndInject = async () => {
      for (const col of cols) {
        if (controller.signal.aborted) return;

        try {
          const response = await api.get(
            `/visualizations/asset/${assetId}/column/${col}`,
            { params: { session_id: sessionId }, signal: controller.signal }
          );

          if (controller.signal.aborted) return;

          const { data } = response.data;
          if (!data || Object.keys(data).length === 0) continue;

          Object.entries(data).forEach(([fid, value]) => {
            const numericId = Number(fid);
            if (isNaN(numericId)) return;

            // Coerce numeric strings to numbers so MapLibre comparisons work correctly
            let finalVal = value;
            if (
              typeof value === "string" &&
              value.trim() !== "" &&
              !isNaN(Number(value))
            ) {
              finalVal = Number(value);
            }

            map.setFeatureState(
              { source: sourceId, sourceLayer: targetLayerId, id: numericId },
              { [col]: finalVal }
            );
          });

          map.triggerRepaint();
        } catch (err: any) {
          if (err?.name === "AbortError" || err?.code === "ERR_CANCELED") return;
          console.error(`[useLogicalLayerData] Failed to inject "${col}":`, err);
        }
      }
    };

    // If the source is not yet registered, wait for it via sourcedata events before injecting.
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
