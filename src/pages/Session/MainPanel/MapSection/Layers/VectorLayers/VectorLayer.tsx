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

  // Use the URL from VectorLayers.tsx directly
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
