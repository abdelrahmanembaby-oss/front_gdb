import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import React, { useEffect } from "react";
import { getColorForLayer } from "../../../../../../utils/colors";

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

const getLayerPaint = (geomType: string, color: string) => {
  const type = getLayerType(geomType);
  switch (type) {
    case "fill":
      return {
        "fill-color": color,
        "fill-opacity": 0.4,
        "fill-outline-color": color,
      };
    case "line":
      return {
        "line-color": color,
        "line-width": 2,
      };
    case "circle":
      return {
        "circle-color": color,
        "circle-radius": 5,
        "circle-stroke-width": 1,
        "circle-stroke-color": "#ffffff",
      };
  }
};

const VectorLayer: React.FC<VectorLayerProps> = ({
  layerData,
  layerIndex,
  metadata,
}) => {
  const color = getColorForLayer(layerIndex);
  const sourceId = `${layerData.name}`;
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
  const sourceMaxZoom = metadata[0]?.maxzoom !== undefined ? Number(metadata[0].maxzoom) : 22;
  
  let sourceBounds: any = metadata[0]?.bounds;
  if (typeof sourceBounds === "string") {
    sourceBounds = sourceBounds.split(",").map(Number);
  } else if (Array.isArray(sourceBounds)) {
    sourceBounds = sourceBounds.map(Number);
  }

  // Use the URL from VectorLayers.tsx directly
  const mvtUrl = layerData.url;

  const sourceProps: any = {
    id: sourceId,
    type: "vector",
    minzoom: isNaN(sourceMinZoom) ? 0 : sourceMinZoom,
    maxzoom: isNaN(sourceMaxZoom) ? 22 : sourceMaxZoom,
    bounds: Array.isArray(sourceBounds) && sourceBounds.length === 4 ? sourceBounds : undefined,
    tiles: [mvtUrl],
    scheme: "xyz",
  };

  return (
    <Source {...sourceProps}>
      {metadata.length > 0 ? (
        metadata.map((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = layerMeta.geometry || "Polygon";
          const sourceLayer = layerMeta.id;

          return (
            <Layer
              key={layerId}
              id={layerId}
              minzoom={0}
              maxzoom={24}
              type={getLayerType(geomType)}
              source={sourceId}
              source-layer={sourceLayer}
              paint={getLayerPaint(geomType, color)}
            />
          );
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
            "fill-opacity": 0.4,
            "fill-outline-color": color,
          }}
        />
      )}
    </Source>
  );
};

export default VectorLayer;
