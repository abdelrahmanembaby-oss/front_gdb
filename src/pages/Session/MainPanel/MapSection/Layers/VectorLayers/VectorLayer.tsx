import { Layer, Source } from "@vis.gl/react-maplibre";
import React from "react";
import { getColorForLayer } from "../../../../../../utils/colors";
import { config } from "../../../../../../config/config";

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
  const geom = geomType.toLowerCase();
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

  // Get min/max zoom from metadata (use first layer's values or defaults)
  const sourceMinZoom = metadata[0]?.minzoom ?? 0;
  const sourceMaxZoom = metadata[0]?.maxzoom ?? 22;

  // Support both PMTiles and dynamic MVT
  const isPmtiles = layerData.url.startsWith("pmtiles://");
  // Use the URL from VectorLayers.tsx directly (already has session_id param)
  const mvtUrl = layerData.url;

  // Debug logging
  console.log(`[VectorLayer] ${layerData.name}:`, {
    url: mvtUrl,
    isPmtiles,
    metadata: metadata.length,
    sourceId
  });

  // Construct source props dynamically to avoid 'undefined' validation errors in MapLibre
  const sourceProps: any = {
    id: sourceId,
    type: "vector",
    minzoom: sourceMinZoom,
    maxzoom: sourceMaxZoom,
  };

  if (isPmtiles) {
    sourceProps.url = mvtUrl;
  } else {
    sourceProps.tiles = [mvtUrl];
    sourceProps.scheme = "xyz";
  }

  return (
    <Source {...sourceProps}>
      {metadata.length > 0 ? (
        metadata.map((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = layerMeta.geometry || "Point";
          // If using dynamic MVT, the DuckDB output 'source-layer' is always 'layer'
          const sourceLayer = !isPmtiles ? 'layer' : layerMeta.id;

          return (
            <Layer
              key={layerId}
              id={layerId}
              minzoom={0} // Allow rendering at all zoom levels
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
          source-layer={!isPmtiles ? 'layer' : undefined}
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
