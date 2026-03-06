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
  sourceLayer?: string;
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
  sourceLayer: resolvedSourceLayer,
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
  // We cap the source's maxzoom (where it stops requesting data) at a reasonable limit (14)
  // for STATIC layers to improve performance.
  // BUT for DYNAMIC layers (geometric views), we lift the cap to 24 so users can see
  // high-precision geometric math at all zoom levels.
  const isDynamic = metadata.some(m => !!m.has_custom_geometry);
  const DEFAULT_MAX_DATA_ZOOM = isDynamic ? 24 : 14;
  const sourceMaxZoom = metadata[0]?.maxzoom !== undefined
    ? Math.min(Number(metadata[0].maxzoom), 24)
    : DEFAULT_MAX_DATA_ZOOM;

  let sourceBounds: any = metadata[0]?.bounds;
  if (typeof sourceBounds === "string") {
    sourceBounds = sourceBounds.split(",").map(Number);
  } else if (Array.isArray(sourceBounds)) {
    sourceBounds = sourceBounds.map(Number);
  }

  const mvtUrl = layerData.url;
  const isTileJson = mvtUrl.toLowerCase().endsWith(".json");
  const isTemplate = mvtUrl.includes("{z}") || mvtUrl.includes("{x}") || mvtUrl.includes("{y}");

  const sourceProps: any = {
    id: sourceId,
    type: "vector",
    // 🚀 TEMPLATE HANDLING: MapLibre requires the 'tiles' array for raw templates.
    // If it's a TileJSON (.json), we use the 'url' property.
    ...(isTemplate ? { tiles: [mvtUrl] } : { url: mvtUrl }),
    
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
      {metadata.length > 0 &&
        metadata.flatMap((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = resolveGeometryType(layerMeta);
          const type = getLayerType(geomType);
          
          // Use the resolved sourceLayer from VectorLayerWrapper (single source of truth).
          // Falls back to per-meta derivation only when rendered standalone (e.g. in tests).
          const isDynamic = !!layerMeta.has_custom_geometry;
          const sourceLayer = isDynamic ? "default" : (resolvedSourceLayer || layerMeta.layer_name || layerMeta.id);
          const isLogical = !!layerMeta.is_logical;

          console.log(`[VectorLayer] Rendering ${layerData.name}:`, {
            isLogical,
            isDynamic,
            sourceLayer,
            rootAssetId: layerMeta.root_asset_id,
            parentAssetId: layerMeta.parent_asset_id
          });
          
          // For logical layers: opacity is driven by _isVisible feature-state injected
          // by useLogicalLayerData. Features without _isVisible default to hidden (null != true).
          // 🛡️ DYNAMIC OVERRIDE: If the layer is a dynamic geometric view, we do NOT use 
          // feature-state filtering because the MVT stream itself is already filtered/transformed.
          const rawFilter = Array.isArray(layerMeta.maplibre_filter) ? layerMeta.maplibre_filter : null;
          const mapFilter = !isLogical ? (rawFilter || undefined) : undefined;
          const stateFilter = (isLogical && !isDynamic) ? ["==", ["feature-state", "_isVisible"], true] : null;

          // Default stroke width differs per geometry type
          const strokeWidth = customStyle?.strokeWidth !== undefined
            ? customStyle.strokeWidth
            : (type === "line" ? 2 : 1);

          // stateFilter is the INCLUSION condition (true = feature is in this view = show it).
          // case: stateFilter=true → baseOpacity (shown), stateFilter=false → 0 (hidden).
          const getOpacity = (baseOpacity: number) => {
            if (!stateFilter) return baseOpacity;
            return ["case", stateFilter, baseOpacity, 0];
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
        })}
    </Source>
  );
};

export default VectorLayer;
