import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import React, { useEffect, useRef } from "react";
import { useDispatch } from "react-redux";
import { setVectorLayerMetadata } from "@/redux/slices/mapSlice";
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

// Map GeoJSON geometry type -> our geometry string
const mvtGeomToString = (geomType: string): string => {
  const g = geomType.toLowerCase();
  if (g.includes("polygon")) return "Polygon";
  if (g.includes("line")) return "LineString";
  return "Point";
};

const VectorLayer: React.FC<VectorLayerProps> = ({
  layerData,
  layerIndex,
  metadata,
}) => {
  const color = getColorForLayer(layerIndex);
  const sourceId = `dynamic-${layerData.name}`;
  const assetId = layerData.assetId ?? layerData.name;
  const { current: map } = useMap();
  const dispatch = useDispatch();
  const detectedRef = useRef(false);

  useEffect(() => {
    if (!map) return;
    detectedRef.current = false;

    const onError = (e: any) => {
      if (e.sourceId === sourceId) {
        console.error(`[VectorLayer] source error — source=${sourceId}`, e.error);
      }
    };

    const onSourceData = (e: any) => {
      if (e.sourceId !== sourceId || !e.tile || detectedRef.current) return;

      // Sample a feature to detect the geometry type
      const features = map.querySourceFeatures(sourceId, { sourceLayer: assetId });
      if (!features.length) return;

      const geomType = features[0]?.geometry?.type ?? "Point";
      detectedRef.current = true;

      dispatch(
        setVectorLayerMetadata({
          assetId,
          metadata: [{ id: assetId, geometry: mvtGeomToString(geomType) }],
        })
      );
    };

    map.on("error", onError);
    map.on("sourcedata", onSourceData);
    return () => {
      map.off("error", onError);
      map.off("sourcedata", onSourceData);
    };
  }, [map, sourceId, assetId, dispatch]);

  const sourceProps: any = {
    id: sourceId,
    type: "vector",
    minzoom: 0,
    maxzoom: 22,
    tiles: [layerData.url],
    scheme: "xyz",
  };

  // If we have bounds in metadata, apply them to the source to avoid out-of-bounds requests
  const bounds = metadata?.[0]?.bounds;
  if (bounds && Array.isArray(bounds) && bounds.length === 4) {
    sourceProps.bounds = bounds;
  }

  // If we have detected metadata, render the correct single layer type
  if (metadata.length > 0) {
    return (
      <Source {...sourceProps}>
        {metadata.map((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = layerMeta.geometry || "Point";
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
        })}
      </Source>
    );
  }

  // Before geometry is detected, render all 3 types with geometry-type filters
  // so the correct one shows immediately without waiting for a re-render
  return (
    <Source {...sourceProps}>
      <Layer
        id={`${sourceId}-fill`}
        type="fill"
        minzoom={0}
        maxzoom={24}
        source={sourceId}
        source-layer={assetId}
        filter={["in", ["geometry-type"], ["literal", ["Polygon", "MultiPolygon"]]]}
        paint={{ "fill-color": color, "fill-opacity": 0.4, "fill-outline-color": color }}
      />
      <Layer
        id={`${sourceId}-line`}
        type="line"
        minzoom={0}
        maxzoom={24}
        source={sourceId}
        source-layer={assetId}
        filter={["in", ["geometry-type"], ["literal", ["LineString", "MultiLineString"]]]}
        paint={{ "line-color": color, "line-width": 2 }}
      />
      <Layer
        id={`${sourceId}-circle`}
        type="circle"
        minzoom={0}
        maxzoom={24}
        source={sourceId}
        source-layer={assetId}
        filter={["in", ["geometry-type"], ["literal", ["Point", "MultiPoint"]]]}
        paint={{ "circle-color": color, "circle-radius": 5, "circle-stroke-width": 1, "circle-stroke-color": "#ffffff" }}
      />
    </Source>
  );
};

export default VectorLayer;
