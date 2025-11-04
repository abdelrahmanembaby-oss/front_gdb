import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import React, { useEffect, useRef } from "react";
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
  const { current: map } = useMap();

  const isFittedRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Get min/max zoom from metadata (use first layer's values or defaults)
  const sourceMinZoom = metadata[0]?.minzoom ?? 0;
  const sourceMaxZoom = metadata[0]?.maxzoom ?? 22;

  useEffect(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (!map || isFittedRef.current) return;

    const tryFit = () => {
      if (!map || isFittedRef.current) return;

      const src = map.getSource(sourceId) as any;
      if (src?.tileBounds) {
        const b = src.tileBounds.bounds ?? src.tileBounds;

        timeoutRef.current = setTimeout(() => {
          if (map && !isFittedRef.current) {
            try {
              map.fitBounds(b.toArray(), { padding: 40, duration: 500 });
              isFittedRef.current = true;
            } catch (err) {
              console.warn(`Failed to fit bounds for vector layer ${sourceId}:`, err);
            }
          }
        }, 210);
      } else {
        timeoutRef.current = setTimeout(tryFit, 250);
      }
    };

    tryFit();

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [map, sourceId]);

  return (
    <Source
      minzoom={sourceMinZoom}
      maxzoom={sourceMaxZoom}
      id={sourceId}
      type="vector"
      url={layerData.url}
    >
      {metadata.length > 0 ? (
        metadata.map((layerMeta) => {
          const layerId = `${sourceId}-${layerMeta.id}`;
          const geomType = layerMeta.geometry || "Point";
          return (
            <Layer
              key={layerId}
              id={layerId}
              minzoom={0} // Allow rendering at all zoom levels
              maxzoom={22} // Overzoom beyond tile maxzoom for pixelated rendering
              type={getLayerType(geomType)}
              source={sourceId}
              source-layer={layerMeta.id}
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