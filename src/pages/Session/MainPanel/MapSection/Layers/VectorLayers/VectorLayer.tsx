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

  // Get min/max zoom and bounds from metadata
  const sourceMinZoom = metadata[0]?.minzoom !== undefined ? Number(metadata[0].minzoom) : 0;
  
  // 🔹 Standard Max Zoom for Static PMTiles
  // We allow overzooming up to 24, but data requests stop at the source's maxzoom.
  const sourceMaxZoom = metadata[0]?.maxzoom !== undefined
    ? Math.min(Number(metadata[0].maxzoom), 24)
    : 14;

  let sourceBounds: any = metadata[0]?.bounds_wgs84;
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
    // PMTiles are served as TileJSON (.json) via our tile server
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

  return (
    <Source {...sourceProps}>
      {metadata.length > 0 &&
        metadata.flatMap((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = resolveGeometryType(layerMeta);
          const type = getLayerType(geomType);
          
          const sourceLayer = resolvedSourceLayer || layerMeta.layer_name || layerMeta.id;
          const isLogical = !!layerMeta.is_logical;

          // For logical layers: visibility is driven by _isVisible feature-state
          // injected by useLogicalLayerData (matching the "Filter Boundary").
          const stateFilter = isLogical ? ["==", ["feature-state", "_isVisible"], true] : null;

          // Default stroke width differs per geometry type
          const strokeWidth = customStyle?.strokeWidth !== undefined
            ? customStyle.strokeWidth
            : (type === "line" ? defaultLineWidthExpression : 1);

          // Inclusion condition: show if not logical, or if logical and _isVisible is true
          const getOpacity = (baseOpacity: number) => {
            if (!stateFilter) return baseOpacity;
            return ["case", stateFilter, baseOpacity, 0];
          };

          if (type === "fill") {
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
                  "fill-color": color,
                  "fill-opacity": getOpacity(fillOpacity),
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
                minzoom={sourceMinZoom}
                maxzoom={24}
                type="line"
                source={sourceId}
                source-layer={sourceLayer}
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
              minzoom={sourceMinZoom}
              maxzoom={24}
              type="circle"
                source={sourceId}
                source-layer={sourceLayer}
                paint={{
                  "circle-color": markerColor,
                  "circle-opacity": getOpacity(markerOpacity),
                  "circle-radius": customStyle?.circleRadius !== undefined
                    ? circleRadius
                    : defaultCircleRadiusExpression,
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
