import { Layer, Source } from "@vis.gl/react-maplibre";
import { FC, memo, useEffect, useState } from "react";

const SELECTED_FEATURE_COLOR = "#ffb200";
const SELECTED_FEATURE_BORDER_COLOR = "#ef4444";

interface SelectedFeatureLayerProps {
  selectedFeatures: GeoJSON.FeatureCollection | null;
}

const SelectedFeatureLayer: FC<SelectedFeatureLayerProps> = memo(({ selectedFeatures }) => {
  if (!selectedFeatures || selectedFeatures.features.length === 0) return null;
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 1200);
    return () => clearTimeout(t);
  }, [selectedFeatures]);

  return (
    <Source
      id="selected-feature-source"
      type="geojson"
      data={selectedFeatures}
    >
      <Layer
        id="selected-feature-fill"
        type="fill"
        filter={["any", ["==", ["geometry-type"], "Polygon"], ["==", ["geometry-type"], "MultiPolygon"]]}
        paint={{
          "fill-color": SELECTED_FEATURE_COLOR,
          "fill-opacity": 0.18,
          "fill-outline-color": SELECTED_FEATURE_COLOR,
        }}
      />
      <Layer
        id="selected-feature-line"
        type="line"
        filter={[
          "any",
          ["==", ["geometry-type"], "LineString"],
          ["==", ["geometry-type"], "MultiLineString"],
          ["==", ["geometry-type"], "Polygon"],
          ["==", ["geometry-type"], "MultiPolygon"],
        ]}
        paint={{
          "line-color": SELECTED_FEATURE_BORDER_COLOR,
          "line-width": flash ? 7 : 4,
          "line-opacity": flash ? 0.95 : 0.8,
        }}
        layout={{
          "line-join": "round",
          "line-cap": "round",
        }}
      />
      <Layer
        id="selected-feature-point"
        type="circle"
        filter={["any", ["==", ["geometry-type"], "Point"], ["==", ["geometry-type"], "MultiPoint"]]}
        paint={{
          "circle-color": SELECTED_FEATURE_COLOR,
          "circle-radius": 7,
          "circle-stroke-width": 2,
          "circle-stroke-color": SELECTED_FEATURE_BORDER_COLOR,
        }}
      />
    </Source>
  );
});

SelectedFeatureLayer.displayName = "SelectedFeatureLayer";

export default SelectedFeatureLayer;
