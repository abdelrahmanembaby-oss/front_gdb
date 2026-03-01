import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import React, { useEffect } from "react";
import { useSelector } from "react-redux";
import { selectLayerStyles } from "../../../../../../redux/slices/mapSlice";
import { getColorForLayer } from "../../../../../../utils/colors";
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
}

const getLayerType = (geomType: string): "fill" | "line" | "circle" => {
  const geom = (geomType || "Polygon").toLowerCase();
  if (geom.includes("polygon")) return "fill";
  if (geom.includes("line") || geom.includes("linestring")) return "line";
  return "circle";
};

const VectorLayer: React.FC<VectorLayerProps> = ({
  layerData,
  layerIndex,
  metadata,
}) => {
  const defaultColor = getColorForLayer(layerIndex);
  const layerStyles = useSelector(selectLayerStyles);
  const customStyle = layerData.assetId ? layerStyles[layerData.assetId] : undefined;

  const sourceId = layerData.assetId || layerData.name;
  const { current: map } = useMap();

  useEffect(() => {
    if (!map) return;

    const onError = (e: any) => {
      if (e.sourceId === sourceId) {
        console.error(`[VectorLayer] MapLibre source error — source=${sourceId}`, e.error);
      }
    };

    map.on("error", onError);
    return () => {
      map.off("error", onError);
    };
  }, [map, sourceId]);

  // Get min/max zoom and bounds from metadata (use first layer's values or defaults)
  const sourceMinZoom = metadata[0]?.minzoom !== undefined ? Number(metadata[0].minzoom) : 0;

  // 🔹 Overzooming Strategy:
  // We cap the source's maxzoom (where it stops requesting data) at a reasonable limit (14).
  // But we allow the layers to go much higher (24) so MapLibre "overzooms" the tiles.
  const DEFAULT_MAX_DATA_ZOOM = 14;
  const sourceMaxZoom = metadata[0]?.maxzoom !== undefined
    ? Math.min(Number(metadata[0].maxzoom), DEFAULT_MAX_DATA_ZOOM)
    : DEFAULT_MAX_DATA_ZOOM;

  let sourceBounds: any = metadata[0]?.bounds;
  if (typeof sourceBounds === "string") {
    sourceBounds = sourceBounds.split(",").map(Number);
  } else if (Array.isArray(sourceBounds)) {
    sourceBounds = sourceBounds.map(Number);
  }

  const mvtUrl = layerData.url;
  const isTileJson = mvtUrl.toLowerCase().endsWith(".json");

  const sourceProps: any = {
    id: sourceId,
    type: "vector",
    url: mvtUrl,
    // Only provide these if it's a raw tile template.
    // If it's a TileJSON (.json), MapLibre handles this internally from the JSON content.
    ...(!isTileJson ? {
      minzoom: isNaN(sourceMinZoom) ? 0 : sourceMinZoom,
      maxzoom: isNaN(sourceMaxZoom) ? 14 : sourceMaxZoom,
      bounds: Array.isArray(sourceBounds) && sourceBounds.length === 4 ? sourceBounds : undefined,
    } : {}),
    scheme: "xyz",
  };

  // Resolve shared style values once
  const color = customStyle?.fillColor || defaultColor;
  const strokeColor = customStyle?.strokeColor || color;
  const showFill = customStyle?.showFill !== undefined ? customStyle.showFill : true;
  const fillOpacity = showFill
    ? (customStyle?.fillOpacity !== undefined ? customStyle.fillOpacity : 0.4)
    : 0;
  const showStroke = customStyle?.showStroke !== undefined ? customStyle.showStroke : true;
  const strokeOpacity = showStroke ? 1 : 0;
  const circleRadius = customStyle?.circleRadius !== undefined ? customStyle.circleRadius : 5;

  return (
    <Source {...sourceProps}>
      {metadata.length > 0 ? (
        metadata.flatMap((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = resolveGeometryType(layerMeta);
          const type = getLayerType(geomType);
          
          // 🚀 The Fix: Use the physical layer_name from tiles
          const sourceLayer = layerMeta.layer_name || layerMeta.id;
          const isLogical = !!layerMeta.is_logical;
          
          // 🔹 Smart Filter Migration 🔹
          // If it's a logical layer, we MUST use the Opacity approach to avoid "Tile Shadowing"
          // where the map hides features based on missing/zeroed tile attributes.
          const rawFilter = Array.isArray(layerMeta.maplibre_filter) ? layerMeta.maplibre_filter : null;
          
          // Convert all 'get' to 'feature-state' for logical layers to ensure we use injected data
          const migrateToState = (expr: any): any => {
            if (!Array.isArray(expr)) return expr;
            if (expr[0] === "get") return ["feature-state", expr[1]];
            return expr.map(migrateToState);
          };

          const stateFilter = isLogical && rawFilter ? migrateToState(rawFilter) : null;
          
          // Only use native filter for non-logical layers
          const mapFilter = !isLogical ? (rawFilter || undefined) : undefined;

          console.log(`[VectorLayer:${layerId}] Rendering Config:`, {
            isLogical,
            rawFilter,
            stateFilter,
            mapFilter
          });

          // Default stroke width differs per geometry type
          const strokeWidth = customStyle?.strokeWidth !== undefined
            ? customStyle.strokeWidth
            : (type === "line" ? 2 : 1);

          // Helper to wrap opacity with state filter if needed
          const getOpacity = (baseOpacity: number) => {
            if (!stateFilter) return baseOpacity;
            // 🚀 The Fix: Use an explicit equality check to ensure the GPU evaluates the boolean correctly.
            const expr = ["case", ["==", stateFilter, true], baseOpacity, 0];
            console.log(`[VectorLayer:${layerId}] Final Opacity Expr:`, expr);
            return expr;
          };

          if (type === "fill") {
            return [
              <Layer
                key={`${layerId}-fill`}
                id={`${layerId}-fill`}
                minzoom={0}
                maxzoom={24}
                type="fill"
                source={sourceId}
                source-layer={sourceLayer}
                {...(mapFilter ? { filter: mapFilter } : {})}
                paint={{
                  "fill-color": color,
                  "fill-opacity": getOpacity(fillOpacity),
                }}
              />,
              <Layer
                key={`${layerId}-stroke`}
                id={`${layerId}-stroke`}
                minzoom={0}
                maxzoom={24}
                type="line"
                source={sourceId}
                source-layer={sourceLayer}
                {...(mapFilter ? { filter: mapFilter } : {})}
                paint={{
                  "line-color": strokeColor,
                  "line-width": strokeWidth,
                  "line-opacity": getOpacity(strokeOpacity),
                }}
              />,
            ];
          }

          if (type === "line") {
            return [
              <Layer
                key={layerId}
                id={layerId}
                minzoom={0}
                maxzoom={24}
                type="line"
                source={sourceId}
                source-layer={sourceLayer}
                {...(mapFilter ? { filter: mapFilter } : {})}
                paint={{
                  "line-color": strokeColor,
                  "line-width": strokeWidth,
                  "line-opacity": getOpacity(strokeOpacity),
                }}
              />,
            ];
          }

          // circle / point
          return [
            <Layer
              key={layerId}
              id={layerId}
              minzoom={0}
              maxzoom={24}
              type="circle"
              source={sourceId}
              source-layer={sourceLayer}
              {...(mapFilter ? { filter: mapFilter } : {})}
              paint={{
                "circle-color": color,
                "circle-opacity": getOpacity(fillOpacity > 0 ? 1 : 0),
                "circle-radius": circleRadius,
                "circle-stroke-width": strokeWidth,
                "circle-stroke-color": strokeColor,
                "circle-stroke-opacity": getOpacity(strokeOpacity),
              }}
            />,
          ];
        })
      ) : (
        <Layer
          id={`${sourceId}-default`}
          type="fill"
          minzoom={0}
          maxzoom={24}
          source={sourceId}
          source-layer={layerData.assetId || sourceId}
          paint={{
            "fill-color": color,
            "fill-opacity": fillOpacity,
          }}
        />
      )}
    </Source>
  );
};

export default VectorLayer;
