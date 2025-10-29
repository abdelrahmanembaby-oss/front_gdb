import React from "react";
import { GeoJSON } from "react-leaflet";
import { interpolateColor } from "../../../../utils/colors";

interface ThematicLayerProps {
  layer: any;
}

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  if (!layer.mapConfig) return null;

  const { geojson, styleConfig, column, tooltipFields } = layer.mapConfig;

  return (
    <GeoJSON
      key={`thematic-${layer.name}`}
      data={geojson}
      style={(feature) => {
        const val = feature?.properties[column];

        if (val === null || val === undefined) {
          return {
            fillColor: styleConfig.noDataColor || "#cccccc",
            weight: 1,
            color: "#000",
            fillOpacity: 0.5,
          };
        }

        if (styleConfig.type === "categorical") {
          return {
            fillColor:
              styleConfig.colorMap[val] ||
              styleConfig.noDataColor ||
              "#cccccc",
            weight: 1,
            color: "#000",
            fillOpacity: 0.7,
          };
        } else if (styleConfig.type === "binned") {
          let binIndex = -1;
          for (let i = 0; i < styleConfig.bins.length - 1; i++) {
            const lowerBound = styleConfig.bins[i];
            const upperBound = styleConfig.bins[i + 1];
            if (i === styleConfig.bins.length - 2) {
              if (val >= lowerBound && val <= upperBound) {
                binIndex = i;
                break;
              }
            } else if (val >= lowerBound && val < upperBound) {
              binIndex = i;
              break;
            }
          }

          return {
            fillColor:
              binIndex >= 0
                ? styleConfig.colors[binIndex]
                : styleConfig.noDataColor || "#cccccc",
            weight: 1,
            color: "#000",
            fillOpacity: 0.7,
          };
        } else if (styleConfig.type === "gradient") {
          const { min, max, colors } = styleConfig;
          if (val < min || val > max) {
            return {
              fillColor: styleConfig.noDataColor || "#cccccc",
              weight: 1,
              color: "#000",
              fillOpacity: 0.7,
            };
          }
          const normalized = (val - min) / (max - min);
          const colorIndex = normalized * (colors.length - 1);
          const lowerIndex = Math.floor(colorIndex);
          const upperIndex = Math.min(
            Math.ceil(colorIndex),
            colors.length - 1
          );

          if (lowerIndex === upperIndex) {
            return {
              fillColor: colors[lowerIndex],
              weight: 1,
              color: "#000",
              fillOpacity: 0.7,
            };
          }

          const t = colorIndex - lowerIndex;
          const interpolatedColor = interpolateColor(
            colors[lowerIndex],
            colors[upperIndex],
            t
          );

          return {
            fillColor: interpolatedColor,
            weight: 1,
            color: "#000",
            fillOpacity: 0.7,
          };
        }

        return {
          fillColor: "#cccccc",
          weight: 1,
          color: "#000",
          fillOpacity: 0.5,
        };
      }}
      onEachFeature={(feature, layerLeaflet) => {
        if (tooltipFields) {
          const tooltipContent = tooltipFields
            .map(
              (f: string) =>
                `<strong>${f}:</strong> ${feature.properties[f] ?? "No Data"}`
            )
            .join("<br/>");
          layerLeaflet.bindTooltip(tooltipContent);
        }
      }}
    />
  );
};

export default ThematicLayer;
