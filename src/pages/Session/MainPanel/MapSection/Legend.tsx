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

  // Helper to strip extension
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

  const hasContent = vectorItems.length > 0 || rasterItems.length > 0;
  if (!hasContent) return null;

  return (
    <div className="z-20 absolute bottom-4 left-4 bg-white/90 rounded-md shadow-md w-[180px] overflow-hidden text-sm">
      {/* Header */}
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

      {/* Content */}
      <div
        className={`transition-all duration-150 ease-in-out ${
          collapsed
            ? "max-h-0 p-0 opacity-0"
            : "max-h-[450px] p-2.5 opacity-100"
        }`}
      >
        {/* Vector Layers */}
        {vectorItems.map((v) => {
          // Find the index of this layer in selectedLayers for consistent coloring
          const colorIndex = selectedLayers.findIndex(l => l.name === v.name);
          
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
        {rasterItems.map((r, i) => (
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
      </div>
    </div>
  );
};

export default Legend;