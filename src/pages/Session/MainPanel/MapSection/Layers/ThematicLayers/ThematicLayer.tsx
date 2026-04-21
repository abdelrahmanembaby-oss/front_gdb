import api from "@/axios/Axios";
import { useVectorTileSource } from "@/hooks/useVectorTileSource";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { selectSelectedFeatureFidsByAsset } from "@/redux/slices/mapSlice";
import { useParams } from "react-router-dom";
import type { MapLayer } from "@/types/map.types";
import { SELECTION_COLOR } from "@/utils/colors";

interface ThematicLayerProps {
  layer: MapLayer;
}

const SELECTED_COLOR = SELECTION_COLOR;

const buildJoinDataQueryKey = (mapConfig: NonNullable<MapLayer["mapConfig"]>) => [
  "join-data",
  mapConfig.asset_id,
  mapConfig.column,
  (mapConfig.map_type || mapConfig.legend?.type || "binned").toLowerCase(),
  (mapConfig.normalize_mode || mapConfig.legend?.normalize_mode || "none").toLowerCase(),
  mapConfig.normalize_by || mapConfig.legend?.normalize_by || null,
] as const;

const MISSING_NUMERIC_VALUE = -999999999;
const MISSING_CATEGORICAL_VALUE = "__griidai_missing__";
const THEMATIC_FALLBACK_COLOR = "#d1d5db";

const getColorKeyForLayerType = (layerType: string) => {
  if (layerType === "fill") return "fill-color";
  if (layerType === "line") return "line-color";
  if (layerType === "circle") return "circle-color";
  return null;
};

const sanitizeFeatureStateExpression = (value: any, mapType: string): any => {
  if (!Array.isArray(value)) return value;

  if (value[0] === "feature-state" && value[1] === "value" && value.length === 2) {
    return mapType === "categorical"
      ? ["coalesce", value, MISSING_CATEGORICAL_VALUE]
      : ["coalesce", ["to-number", value], MISSING_NUMERIC_VALUE];
  }

  return value.map((entry) => sanitizeFeatureStateExpression(entry, mapType));
};

const buildSafePaint = (
  paint: Record<string, any> | undefined,
  layerType: string,
  mapType: string
) => {
  const nextPaint = Object.fromEntries(
    Object.entries(paint || {}).map(([key, value]) => [
      key,
      sanitizeFeatureStateExpression(value, mapType),
    ])
  );

  const colorKey = getColorKeyForLayerType(layerType);
  if (colorKey && nextPaint[colorKey] !== undefined) {
    nextPaint[colorKey] = [
      "case",
      ["!=", ["feature-state", "value"], null],
      nextPaint[colorKey],
      THEMATIC_FALLBACK_COLOR,
    ];
  }

  return nextPaint;
};

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  const { mapConfig } = layer;
  const { id: sessionId } = useParams<{ id: string }>();
  const { current: map } = useMap();
  const appliedRef = useRef<string | null>(null);
  const appliedStateRef = useRef<Map<string | number, string | number>>(new Map());
  const prevSelectedByLayerRef = useRef<Record<string, Set<string>>>({});
  const appliedScopeRef = useRef<{ sourceId: string; sourceLayer: string } | null>(null);
  const [styleTick, setStyleTick] = useState(0);
  const selectedFeatureFidsByAsset = useSelector(selectSelectedFeatureFidsByAsset);

  if (!mapConfig?.id) return null;

  const { id, maplibre, data_url, join_field = "griidai_fid", asset_id } = mapConfig;
  const joinDataQueryKey = useMemo(() => buildJoinDataQueryKey(mapConfig), [mapConfig]);
  const selectedFids = useMemo(() => {
    if (!asset_id) return [] as string[];
    return selectedFeatureFidsByAsset?.[asset_id] || [];
  }, [selectedFeatureFidsByAsset, asset_id]);

  // 0. Listen for style changes (Basemap Toggles)
  // When setStyle is called, MapLibre wipes all feature states.
  // We must clear our sync marker and re-apply colors.
  useEffect(() => {
    if (!map) return;
    const onStyleLoad = () => {
      appliedRef.current = null;
      appliedStateRef.current = new Map(); // clear so delta detection forces full re-application
      prevSelectedByLayerRef.current = {};
      setStyleTick(t => t + 1);
    };
    map.on("style.load", onStyleLoad);
    return () => {
      map.off("style.load", onStyleLoad);
    };
  }, [map]);

  // 1. Always resolve tile URL from the live access endpoint — never from stored mapConfig.
  const { url: sourceUrl, token, isLoading: loadingTiles } = useVectorTileSource(asset_id, sessionId);

  useEffect(() => {
    if (!token || !sourceUrl) return;
    const host = new URL(sourceUrl).host;
    sessionStorage.setItem(`ext_tile_key_${host}`, token);
  }, [sourceUrl, token]);

  // 2. Fetch Analytical Data for Join (if using Feature State)
  const { data: joinData, dataUpdatedAt } = useQuery({
    queryKey: joinDataQueryKey,
    queryFn: async ({ signal }) => {
      if (!data_url) return null;
      const { data } = await api.get(data_url, { signal });
      // 🚀 Compatibility Layer: handle both raw object (optimized) and legacy { data: ... } wrapped object
      if (data && typeof data === 'object' && !data.data) {
        return { data: data };
      }
      return data;
    },
    enabled: !!data_url && !!asset_id,
    staleTime: 10 * 60 * 1000,
  });


  const coerceFeatureId = (fid: string) => {
    if (fid === "") return fid;
    const asNumber = Number(fid);
    if (!Number.isNaN(asNumber) && String(asNumber) === fid) return asNumber;
    return fid;
  };

  useEffect(() => {
    if (!map || !id || !asset_id) return;
    const sourceLayer =
      mapConfig?.tile_source_layer ||
      maplibre?.layers?.[0]?.["source-layer"] ||
      "default";

    const next = new Set((selectedFids || []).map(String));

    const applySelectionState = () => {
      const prev = prevSelectedByLayerRef.current[sourceLayer] || new Set<string>();

      prev.forEach((fid) => {
        if (!next.has(fid)) {
          try {
            map.setFeatureState({ source: id, sourceLayer, id: coerceFeatureId(fid) }, { selected: false });
          } catch {}
        }
      });

      next.forEach((fid) => {
        if (!prev.has(fid)) {
          try {
            map.setFeatureState({ source: id, sourceLayer, id: coerceFeatureId(fid) }, { selected: true });
          } catch {}
        }
      });

      prevSelectedByLayerRef.current[sourceLayer] = new Set(next);
    };

    // If source is already registered, apply immediately; otherwise wait for it
    let applied = false;
    if (map.getSource(id)) {
      applySelectionState();
      applied = true;
    }

    const onSourceData = (e: any) => {
      if (!applied && e.sourceId === id && map.getSource(id)) {
        applied = true;
        map.off("sourcedata", onSourceData);
        applySelectionState();
      }
    };

    if (!applied) {
      map.on("sourcedata", onSourceData);
    }

    return () => {
      map.off("sourcedata", onSourceData);
      const current = prevSelectedByLayerRef.current[sourceLayer] || new Set<string>();
      current.forEach((fid) => {
        try {
          map.setFeatureState({ source: id, sourceLayer, id: coerceFeatureId(fid) }, { selected: false });
        } catch {}
      });
      delete prevSelectedByLayerRef.current[sourceLayer];
    };
  }, [map, id, asset_id, maplibre, mapConfig?.tile_source_layer, selectedFids, styleTick]);

  // 3. Apply Feature State when map and data are ready
  useEffect(() => {
    if (!map || !joinData || !joinData.data || !sourceUrl) return;

    const mapType = (mapConfig?.map_type || mapConfig?.legend?.type || "binned").toLowerCase();
    const sourceId = id;
    const sourceLayer =
      mapConfig?.tile_source_layer ||
      maplibre?.layers?.[0]?.["source-layer"] ||
      "default";
    const expectsNumeric = mapType === "binned" || mapType === "gradient";
    const normalizedEntries = Object.entries(joinData.data).flatMap(([fid, rawValue]) => {
      if (rawValue === null || rawValue === undefined) return [];
      const normalizedValue = expectsNumeric
        ? (typeof rawValue === "number" ? rawValue : Number(rawValue))
        : String(rawValue);
      if (expectsNumeric && Number.isNaN(normalizedValue)) return [];
      const numericId = Number(fid);
      const finalId = Number.isNaN(numericId) ? fid : numericId;
      return [[finalId, normalizedValue] as const];
    });
    const applyKey = `${id}-${sourceLayer}-${mapType}-${dataUpdatedAt}-${normalizedEntries.length}`;
    if (appliedRef.current === applyKey) return;

    let cancelled = false;

    const applyState = async () => {
      if (!map.getSource(sourceId)) return;

      const previous = appliedStateRef.current;
      const next = new Map<string | number, string | number>(normalizedEntries);
      const previousScope = appliedScopeRef.current;

      if (
        previousScope &&
        (previousScope.sourceId !== sourceId || previousScope.sourceLayer !== sourceLayer)
      ) {
        map.removeFeatureState({ source: previousScope.sourceId, sourceLayer: previousScope.sourceLayer });
        previous.clear();
      }

      const removals: Array<string | number> = [];
      previous.forEach((_value, featureId) => {
        if (!next.has(featureId)) removals.push(featureId);
      });

      const updates = normalizedEntries.filter(([featureId, value]) => previous.get(featureId) !== value);
      if (!removals.length && !updates.length) {
        appliedRef.current = applyKey;
        return;
      }

      removals.forEach((featureId) => {
        map.removeFeatureState({ source: sourceId, sourceLayer, id: featureId });
      });

      const batchSize = 2000;
      for (let i = 0; i < updates.length; i += batchSize) {
        if (cancelled) return;
        const batch = updates.slice(i, i + batchSize);
        batch.forEach(([featureId, value]) => {
          map.setFeatureState({ source: sourceId, sourceLayer, id: featureId }, { value });
        });
        if (i + batchSize < updates.length) {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
      }

      appliedStateRef.current = next;
      appliedScopeRef.current = { sourceId, sourceLayer };
      appliedRef.current = applyKey;
    };

    const ensureSourceAndApply = () => {
      if (!map.getSource(sourceId) || !map.isSourceLoaded(sourceId)) return false;
      void applyState();
      return true;
    };

    if (ensureSourceAndApply()) {
      return () => {
        cancelled = true;
      };
    }

    const onData = (e: any) => {
      if (e.sourceId === sourceId && e.isSourceLoaded && ensureSourceAndApply()) {
        map.off("sourcedata", onData);
      }
    };

    map.on("sourcedata", onData);
    return () => {
      cancelled = true;
      map.off("sourcedata", onData);
    };
  }, [map, joinData, dataUpdatedAt, id, sourceUrl, maplibre, mapConfig, styleTick]);

  if (loadingTiles || !sourceUrl) return null;

  const safeMapType = (mapConfig?.map_type || mapConfig?.legend?.type || "binned").toLowerCase();

  return (
    <Source id={id} type="vector" url={sourceUrl} scheme="xyz" promoteId={join_field}>
      {maplibre?.layers?.map((mlLayer: any) => {
        const highlightLayer = (() => {
          if (mlLayer.type === "fill") {
            return (
              <Layer
                key={`${mlLayer.id}-selected`}
                id={`${mlLayer.id}-selected`}
                type="line"
                source={id}
                source-layer={mlLayer["source-layer"]}
                paint={{
                  "line-color": SELECTED_COLOR,
                  "line-width": 2,
                  "line-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 1, 0],
                }}
              />
            );
          }
          if (mlLayer.type === "line") {
            return (
              <Layer
                key={`${mlLayer.id}-selected`}
                id={`${mlLayer.id}-selected`}
                type="line"
                source={id}
                source-layer={mlLayer["source-layer"]}
                paint={{
                  "line-color": SELECTED_COLOR,
                  "line-width": 4,
                  "line-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 1, 0],
                }}
              />
            );
          }
          if (mlLayer.type === "circle") {
            return (
              <Layer
                key={`${mlLayer.id}-selected`}
                id={`${mlLayer.id}-selected`}
                type="circle"
                source={id}
                source-layer={mlLayer["source-layer"]}
                paint={{
                  "circle-color": SELECTED_COLOR,
                  "circle-radius": 8,
                  "circle-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 1, 0],
                  "circle-stroke-color": SELECTED_COLOR,
                  "circle-stroke-width": 1,
                }}
              />
            );
          }
          return null;
        })();

        const baseLayer = (
          <Layer
            key={mlLayer.id}
            id={mlLayer.id}
            type={mlLayer.type}
            source={id}
            source-layer={mlLayer["source-layer"]}
            paint={buildSafePaint(mlLayer.paint, mlLayer.type, safeMapType)}
            layout={mlLayer.layout || {}}
          />
        );

        if (highlightLayer) {
          return [baseLayer, highlightLayer];
        }

        return baseLayer;
      })}
    </Source>
  );
};

export default ThematicLayer;
