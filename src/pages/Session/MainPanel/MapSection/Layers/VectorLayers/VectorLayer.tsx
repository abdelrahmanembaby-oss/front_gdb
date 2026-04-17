import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { selectLayerStyles, selectIsIsolated, selectSelectedFeatureFidsByAsset, selectActiveTableAssetId, selectFlashFeature } from "../../../../../../redux/slices/mapSlice";
import { getColorForLayerId, SELECTION_COLOR, FLASH_COLOR as SHARED_FLASH_COLOR } from "../../../../../../utils/colors";
import { resolveGeometryType } from "../../../../../../utils/mapUtils";

interface VectorLayerMetadata {
  id: string;
  geometry: string;
  minzoom?: number;
  maxzoom?: number;
  [key: string]: any;
}

interface VectorData {
  name: string;
  url: string;
  assetId?: string;
}

interface VectorLayerProps {
  layerData: VectorData;
  layerIndex: number;
  metadata: VectorLayerMetadata[];
  sourceLayer?: string;
}

const getLayerType = (geomType: string): "fill" | "line" | "circle" => {
  const geom = (geomType || "Polygon").toLowerCase();
  if (geom.includes("polygon")) return "fill";
  if (geom.includes("line") || geom.includes("linestring")) return "line";
  return "circle";
};

const defaultLineWidthExpression = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4, 0.75,
  8, 1.25,
  12, 2,
  16, 3.5,
  20, 6,
] as const;

const defaultCircleRadiusExpression = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4, 1.5,
  8, 2.5,
  12, 4.5,
  16, 7,
  20, 10,
] as const;

const SELECTED_COLOR = SELECTION_COLOR;
const FLASH_COLOR = SHARED_FLASH_COLOR;

const coerceFeatureId = (fid: string) => {
  if (fid === "") return fid;
  const asNumber = Number(fid);
  if (!Number.isNaN(asNumber) && String(asNumber) === fid) return asNumber;
  return fid;
};

const flashFeatureState = (
  map: any,
  sourceId: string,
  sourceLayer: string,
  fid: string | number,
  timeoutsRef: React.MutableRefObject<Record<string, ReturnType<typeof setTimeout>>>
) => {
  const key = `${sourceLayer}:${fid}`;
  try {
    map.setFeatureState({ source: sourceId, sourceLayer, id: fid }, { flash: true });
  } catch {}
  if (timeoutsRef.current[key]) {
    clearTimeout(timeoutsRef.current[key]);
  }
  timeoutsRef.current[key] = setTimeout(() => {
    try {
      map.setFeatureState({ source: sourceId, sourceLayer, id: fid }, { flash: false });
    } catch {}
  }, 650);
};

const VectorLayer: React.FC<VectorLayerProps> = ({
  layerData,
  layerIndex,
  metadata,
  sourceLayer: resolvedSourceLayer,
}) => {
  const defaultColor = getColorForLayerId(layerData.assetId || layerData.name, layerIndex);
  const layerStyles = useSelector(selectLayerStyles);
  const customStyle = layerData.assetId ? layerStyles[layerData.assetId] : undefined;
  const isIsolated = useSelector(selectIsIsolated);
  const selectedFeatureFidsByAsset = useSelector(selectSelectedFeatureFidsByAsset);
  const activeTableAssetId = useSelector(selectActiveTableAssetId);
  const flashFeature = useSelector(selectFlashFeature);

  const sourceId = layerData.assetId || layerData.name;
  const { current: map } = useMap();

  const fidField = useMemo(() => {
    return metadata?.[0]?.join_field || "griidai_fid";
  }, [metadata]);

  useEffect(() => {
    if (!map) return;

    const onError = (e: any) => {
      if (e.sourceId === sourceId) {
        console.error("VectorLayer error:", sourceId, e.error);
      }
    };

    map.on("error", onError);
    return () => {
      map.off("error", onError);
    };
  }, [map, sourceId]);

  // Get min/max zoom and bounds from metadata
  const sourceMinZoom = metadata[0]?.minzoom !== undefined ? Number(metadata[0].minzoom) : 0;
  
  // 🔹 Standard Max Zoom for Static PMTiles
  // We allow overzooming up to 24, but data requests stop at the source's maxzoom.
  const sourceMaxZoom = metadata[0]?.maxzoom !== undefined
    ? Math.min(Number(metadata[0].maxzoom), 24)
    : 14;

  const sourceBounds = Array.isArray(metadata[0]?.bounds_wgs84) 
    ? metadata[0].bounds_wgs84.map(Number) 
    : undefined;

  const mvtUrl = layerData.url;
  const isTileJson = mvtUrl.toLowerCase().endsWith(".json");
  const isTemplate = mvtUrl.includes("{z}") || mvtUrl.includes("{x}") || mvtUrl.includes("{y}");

  const sourceProps: any = {
    id: sourceId,
    type: "vector",
    // PMTiles are served as TileJSON (.json) via our tile server
    ...(isTemplate ? { tiles: [mvtUrl] } : { url: mvtUrl }),
    
    ...(!isTileJson ? {
      minzoom: isNaN(sourceMinZoom) ? 0 : sourceMinZoom,
      maxzoom: isNaN(sourceMaxZoom) ? 14 : sourceMaxZoom,
      bounds: Array.isArray(sourceBounds) && sourceBounds.length === 4 ? sourceBounds : undefined,
    } : {}),
    scheme: "xyz",
    promoteId: fidField,
  };

  // Resolve shared style values once
  const color = customStyle?.fillColor || defaultColor;
  const markerColor = customStyle?.markerColor || color;
  const strokeColor = customStyle?.strokeColor || color;
  const showFill = customStyle?.showFill !== undefined ? customStyle.showFill : true;
  const fillOpacity = showFill
    ? (customStyle?.fillOpacity !== undefined ? customStyle.fillOpacity : 0.4)
    : 0;
  const showMarkers = customStyle?.showMarkers !== undefined ? customStyle.showMarkers : true;
  const markerOpacity = showMarkers
    ? (customStyle?.markerOpacity !== undefined ? customStyle.markerOpacity : 1)
    : 0;
  const showStroke = customStyle?.showStroke !== undefined ? customStyle.showStroke : true;
  const strokeOpacity = showStroke ? 1 : 0;
  const circleRadius = customStyle?.circleRadius !== undefined ? customStyle.circleRadius : 5;

  // 💡 Map Isolation Logic: Dim unselected features if isolated mode is ON
  const isThisLayerActive = layerData.assetId === activeTableAssetId;

  const selectedFidsForLayer = useMemo(() => {
    const assetId = layerData.assetId;
    if (!assetId) return [];
    return selectedFeatureFidsByAsset?.[assetId] || [];
  }, [selectedFeatureFidsByAsset, layerData.assetId]);

  const selectedFidsForIsolation = useMemo(() => {
    if (!isIsolated || !isThisLayerActive) return [];
    return selectedFeatureFidsByAsset?.[activeTableAssetId || ""] || [];
  }, [isIsolated, isThisLayerActive, selectedFeatureFidsByAsset, activeTableAssetId]);

  const prevSelectedByLayerRef = useRef<Record<string, Set<string>>>({});
  const flashTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [styleTick, setStyleTick] = useState(0);

  useEffect(() => {
    if (!map) return;
    const onStyleLoad = () => {
      // Basemap setStyle resets feature-state; force re-application from Redux selection.
      prevSelectedByLayerRef.current = {};
      setStyleTick((v) => v + 1);
    };
    map.on("style.load", onStyleLoad);
    return () => {
      map.off("style.load", onStyleLoad);
    };
  }, [map]);

  useEffect(() => {
    if (!map || !sourceId) return;
    if (!metadata || metadata.length === 0) return;

    const nextSet = new Set((selectedFidsForLayer || []).map(String));

    const applySelectionState = () => {
      metadata.forEach((layerMeta) => {
        const sourceLayer = resolvedSourceLayer || layerMeta.layer_name || layerMeta.id;
        if (!sourceLayer) return;

        const prev = prevSelectedByLayerRef.current[sourceLayer] || new Set<string>();

        // Clear deselected
        prev.forEach((id) => {
          if (!nextSet.has(id)) {
            try {
              map.setFeatureState({ source: sourceId, sourceLayer, id }, { selected: false });
            } catch {}
          }
        });

        // Set newly selected
        nextSet.forEach((id) => {
          if (!prev.has(id)) {
            try {
              map.setFeatureState({ source: sourceId, sourceLayer, id }, { selected: true });
            } catch {}
          }
        });

        prevSelectedByLayerRef.current[sourceLayer] = new Set(nextSet);
      });
    };

    // If source is already registered, apply immediately; otherwise wait for it
    let applied = false;
    if (map.getSource(sourceId)) {
      applySelectionState();
      applied = true;
    }

    const onSourceData = (e: any) => {
      if (!applied && e.sourceId === sourceId && map.getSource(sourceId)) {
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
      // Cleanup selected state when layer unmounts or source changes
      metadata.forEach((layerMeta) => {
        const sourceLayer = resolvedSourceLayer || layerMeta.layer_name || layerMeta.id;
        if (!sourceLayer) return;
        const prev = prevSelectedByLayerRef.current[sourceLayer] || new Set<string>();
        prev.forEach((id) => {
          try {
            map.setFeatureState({ source: sourceId, sourceLayer, id }, { selected: false });
          } catch {}
        });
        delete prevSelectedByLayerRef.current[sourceLayer];
      });
    };
  }, [map, sourceId, metadata, resolvedSourceLayer, selectedFidsForLayer, styleTick]);

  useEffect(() => {
    if (!map || !sourceId) return;
    if (!metadata || metadata.length === 0) return;
    if (!flashFeature || flashFeature.assetId !== layerData.assetId) return;

    const fid = coerceFeatureId(String(flashFeature.fid));

    metadata.forEach((layerMeta) => {
      const sourceLayer = resolvedSourceLayer || layerMeta.layer_name || layerMeta.id;
      if (!sourceLayer) return;
      flashFeatureState(map, sourceId, sourceLayer, fid, flashTimeoutsRef);
    });
  }, [map, sourceId, metadata, resolvedSourceLayer, flashFeature, layerData.assetId]);

  // Avoid zoom-based expressions inside case/let. Keep width constant and
  // use color/opacity for selection/flash to satisfy MapLibre constraints.

  return (
    <Source {...sourceProps}>
      {metadata.length > 0 &&
        metadata.flatMap((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = resolveGeometryType(layerMeta);
          const type = getLayerType(geomType);
          
          const sourceLayer = resolvedSourceLayer || layerMeta.layer_name || layerMeta.id;

          // Default stroke width differs per geometry type
          const strokeWidth = customStyle?.strokeWidth !== undefined
            ? customStyle.strokeWidth
            : (type === "line" ? defaultLineWidthExpression : 1);

          const isSelectedExpr = ["boolean", ["feature-state", "selected"], false];

          /**
           * 💡 MapLibre Syntax Guard:
           * "zoom" expressions (interpolate/step) MUST be top-level. They cannot be nested inside ["case"].
           * To highlight selected features, we apply a relative boost (+2px) to the base width.
           */
          const applySelectionWidth = (baseValue: any, boost: number = 2) => {
            const isSelected = ["boolean", ["feature-state", "selected"], false];

            if (typeof baseValue === "number") {
              return ["case", isSelected, baseValue + boost, baseValue];
            }

            if (Array.isArray(baseValue) && baseValue[0] === "interpolate") {
              const newExpr = [...baseValue];
              // MapLibre interpolation: [ 'interpolate', ['linear'], ['zoom'], stop1, val1, stop2, val2, ... ]
              // We apply the boost to each value in the interpolation stops.
              for (let i = 4; i < newExpr.length; i += 2) {
                newExpr[i] = ["case", isSelected, ["+", newExpr[i], boost], newExpr[i]];
              }
              return newExpr;
            }

            return ["case", isSelected, ["+", baseValue, boost], baseValue];
          };

          // Inclusion condition: show if it matches the selection isolation (if any)
          const getOpacity = (baseOpacity: number) => {
            let expr: any = baseOpacity;

            // Handle Selection Isolation (Map Dimming)
            if (isIsolated && isThisLayerActive && selectedFidsForIsolation.length > 0) {
              const isSelectedExpr = ["boolean", ["feature-state", "selected"], false];
              return ["case", isSelectedExpr, baseOpacity, 0.05];
            }

            return expr;
          };

          if (type === "fill") {
            const baseFillOpacity = getOpacity(fillOpacity);
            const selectedFillOpacity = 0.8;
            const flashFillOpacity = 0.9;
            return [
              <Layer
                key={`${layerId}-fill`}
                id={`${layerId}-fill`}
                minzoom={sourceMinZoom}
                maxzoom={24}
                type="fill"
                source={sourceId}
                source-layer={sourceLayer}
                paint={{
                  "fill-color": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    FLASH_COLOR,
                    ["boolean", ["feature-state", "selected"], false],
                    SELECTED_COLOR,
                    color,
                  ],
                  "fill-opacity": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    flashFillOpacity,
                    ["boolean", ["feature-state", "selected"], false],
                    selectedFillOpacity,
                    baseFillOpacity,
                  ],
                }}
              />,
              <Layer
                key={`${layerId}-stroke`}
                id={`${layerId}-stroke`}
                minzoom={sourceMinZoom}
                maxzoom={24}
                type="line"
                source={sourceId}
                source-layer={sourceLayer}
                paint={{
                  "line-color": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    FLASH_COLOR,
                    ["boolean", ["feature-state", "selected"], false],
                    SELECTED_COLOR,
                    strokeColor,
                  ],
                  "line-width": applySelectionWidth(strokeWidth, 2),
                  "line-opacity": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    1,
                    getOpacity(strokeOpacity),
                  ],
                }}
              />,
            ];
          }

          if (type === "line") {
            return [
              <Layer
                key={layerId}
                id={layerId}
                minzoom={sourceMinZoom}
                maxzoom={24}
                type="line"
                source={sourceId}
                source-layer={sourceLayer}
                paint={{
                  "line-color": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    FLASH_COLOR,
                    ["boolean", ["feature-state", "selected"], false],
                    SELECTED_COLOR,
                    strokeColor,
                  ],
                  "line-width": applySelectionWidth(strokeWidth, 2),
                  "line-opacity": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    1,
                    getOpacity(strokeOpacity),
                  ],
                }}
              />,
            ];
          }

          // circle / point
          return [
            <Layer
              key={layerId}
              id={layerId}
              minzoom={sourceMinZoom}
              maxzoom={24}
              type="circle"
                source={sourceId}
                source-layer={sourceLayer}
                paint={{
                  "circle-color": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    FLASH_COLOR,
                    ["boolean", ["feature-state", "selected"], false],
                    SELECTED_COLOR,
                    markerColor,
                  ],
                  "circle-opacity": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    1,
                    getOpacity(markerOpacity),
                  ],
                  "circle-radius": (customStyle?.circleRadius !== undefined
                    ? circleRadius
                    : defaultCircleRadiusExpression),
                  "circle-stroke-width": applySelectionWidth(strokeWidth, 2),
                  "circle-stroke-color": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    FLASH_COLOR,
                    ["boolean", ["feature-state", "selected"], false],
                    SELECTED_COLOR,
                    strokeColor,
                  ],
                  "circle-stroke-opacity": [
                    "case",
                    ["boolean", ["feature-state", "flash"], false],
                    1,
                    getOpacity(strokeOpacity),
                  ],
                }}
            />,
          ];
        })}
    </Source>
  );
};

export default VectorLayer;
