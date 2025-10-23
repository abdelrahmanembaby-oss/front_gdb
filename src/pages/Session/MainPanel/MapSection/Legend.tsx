import { useState } from "react";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";
import rasterGrid from "../../../../assets/images/grid.svg";

interface LegendProps {
  vectorQueries: Array<{
    data?: { name: string; data: GeoJSON.FeatureCollection };
  }>;
  rasterQueries: Array<{ data?: { url: string; name: string } }>;
  selectedLayers: any[];
  getColorForLayer: (index: number) => string;
}

const Legend: React.FC<LegendProps> = ({
  vectorQueries,
  rasterQueries,
  selectedLayers,
  getColorForLayer,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const stripExtension = (filename: string) =>
    filename.replace(/\.[^/.]+$/, "");

  const vectorItems = vectorQueries
    .map((q) => q.data)
    .filter(Boolean)
    .map((d) => ({ name: d!.name }));

  const rasterItems = rasterQueries
    .map((q) => q.data)
    .filter(Boolean)
    .map((d) => ({ name: d!.name }));

  const thematicItems = selectedLayers
    .filter((l) => l.layerType === "thematic" && l.mapConfig)
    .map((l) => ({ name: l.name, mapConfig: l.mapConfig }));

  const hasContent =
    vectorItems.length > 0 ||
    rasterItems.length > 0 ||
    thematicItems.length > 0;
  if (!hasContent) return null;

  return (
    <div className="z-20 absolute bottom-4 left-4 bg-white/90 rounded-md shadow-md w-[200px] overflow-hidden text-sm">
      <div
        className="flex justify-between items-center px-3 py-1.5 cursor-pointer select-none"
        onClick={() => setCollapsed((prev) => !prev)}
      >
        <span className="font-semibold text-sm">Legend</span>
        {collapsed ? (
          <FaChevronUp className="w-4 h-4" />
        ) : (
          <FaChevronDown className="w-4 h-4" />
        )}
      </div>

      <div
        className={`transition-all duration-150 ease-in-out ${
          collapsed
            ? "max-h-0 p-0 opacity-0"
            : "max-h-50 overflow-y-auto p-2.5 opacity-100"
        }`}
      >
        {/* Vector Layers */}
        {vectorItems.map((v) => {
          const colorIndex = selectedLayers.findIndex((l) => l.name === v.name);
          return (
            <div key={v.name} className="mb-1.5 flex items-center gap-1.5">
              <div
                className="w-3 h-3 inline-block flex-shrink-0"
                style={{ backgroundColor: getColorForLayer(colorIndex) }}
              />
              <div
                className="font-medium text-xs truncate"
                title={stripExtension(v.name)}
              >
                {stripExtension(v.name)}
              </div>
            </div>
          );
        })}

        {/* Raster Layers */}
        {rasterItems.map((r) => (
          <div key={r.name} className="mb-1.5 flex items-center gap-1.5">
            <img
              src={rasterGrid}
              alt="Raster legend"
              className="w-3 h-3 inline-block flex-shrink-0"
            />
            <div
              className="font-medium text-xs truncate"
              title={stripExtension(r.name)}
            >
              {stripExtension(r.name)}
            </div>
          </div>
        ))}

        {/* Thematic Layers */}
        {thematicItems.map((t) => {
          const { styleConfig, column } = t.mapConfig;
          return (
            <div key={t.name} className="mb-2">
              <div className="font-semibold text-xs mb-1 truncate">
                {stripExtension(t.name)}
              </div>

              {/* Categorical */}
              {styleConfig.type === "categorical" &&
                Object.entries(styleConfig.colorMap).map(
                  ([category, color]) => (
                    <div
                      key={category}
                      className="flex items-center mb-1 gap-1.5"
                    >
                      <span
                        className="w-3 h-3 inline-block"
                        style={{ backgroundColor: color }}
                      />
                      <span className="text-xs truncate">{category}</span>
                    </div>
                  )
                )}

              {/* Binned / Gradient */}
              {(styleConfig.type === "binned" ||
                styleConfig.type === "gradient") &&
                styleConfig.colors.map((color: string, idx: number) => {
                  let label = "";
                  if (styleConfig.type === "binned") {
                    const binStart = styleConfig.bins[idx];
                    const binEnd = styleConfig.bins[idx + 1];
                    if (binEnd !== undefined)
                      label = `${binStart.toFixed(2)} – ${binEnd.toFixed(2)}`;
                  } else if (styleConfig.type === "gradient") {
                    const { min, max } = styleConfig;
                    const step = (max - min) / styleConfig.colors.length;
                    label = `${(min + step * idx).toFixed(2)} – ${(
                      min +
                      step * (idx + 1)
                    ).toFixed(2)}`;
                  }
                  return (
                    <div key={idx} className="flex items-center mb-1 gap-1.5">
                      <span
                        className="w-3 h-3 inline-block"
                        style={{ backgroundColor: color }}
                      />
                      <span className="text-xs truncate">{label}</span>
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Legend;
