import L from "leaflet";
import React from "react";
import { GeoJSON } from "react-leaflet";
import { getColorForLayer } from "../../../../utils/colors";

interface VectorLayerProps {
  layerData: {
    name: string;
    data: GeoJSON.FeatureCollection;
  };
  selectedLayers: any[];
  onFeatureClick: (properties: any, latLng: L.LatLng) => void;
}

const VectorLayer: React.FC<VectorLayerProps> = ({
  layerData,
  selectedLayers,
  onFeatureClick,
}) => {
  const geojson = layerData.data;
  const isSelected = selectedLayers.some((l) => l.name === layerData.name);
  if (!isSelected) return null;

  const colorIndex = selectedLayers.findIndex((l) => l.name === layerData.name);
  const color = getColorForLayer(colorIndex);

  return (
    <GeoJSON
      key={`vector-${layerData.name}`}
      data={geojson}
      style={(feature) => {
        const geometryType = feature?.geometry?.type;

        if (geometryType === "Polygon" || geometryType === "MultiPolygon") {
          return {
            fillColor: color,
            fillOpacity: 0.3,
            color: color,
            weight: 2,
          };
        } else if (
          geometryType === "LineString" ||
          geometryType === "MultiLineString"
        ) {
          return {
            color: color,
            weight: 2,
          };
        }
        return {};
      }}
      pointToLayer={(feature, latlng) =>
        L.circleMarker(latlng, {
          radius: 5,
          fillColor: color,
          color: "#fff",
          weight: 1,
          opacity: 1,
          fillOpacity: 0.8,
        })
      }
      eventHandlers={{
        click: (e) => {
          L.DomEvent.stopPropagation(e);
          if (e.propagatedFrom?.feature?.properties) {
            onFeatureClick(e.propagatedFrom.feature.properties, e.latlng);
          }
        },
      }}
    />
  );
};

export default VectorLayer;
