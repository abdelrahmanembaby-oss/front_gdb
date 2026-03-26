import rasterGrid from "@/assets/images/grid.svg";
import {
  selectLayerStyles,
  selectSelectedLayers,
  selectVectorLayersMetadata,
} from "@/redux/slices/mapSlice";
import { getColorForLayer } from "@/utils/colors";
import { getBasename } from "@/utils/files";
import { resolveGeometryType } from "@/utils/mapUtils";
import { useState } from "react";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";
import { useSelector } from "react-redux";
import { LayerType } from "@/constants/layerTypes";
import SymbologyEditor from "./Layers/VectorLayers/SymbologyEditor";
import ThematicStyleEditor from "./Layers/ThematicLayers/ThematicStyleEditor";
import { useParams } from "react-router-dom";

const Legend: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedLegends, setExpandedLegends] = useState<Record<string, boolean>>({});
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const layerStyles = useSelector(selectLayerStyles);
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);

  const vectorItems = selectedLayers
    .filter((l) => l.layerType === LayerType.VECTOR && l.assetId)
    .map((l) => ({
      name: l.name,
      assetId: l.assetId!,
      assetName: getBasename(l.name),
      displayName: getBasename(l.name),
    }));

  const rasterItems = selectedLayers
    .filter((l) => l.layerType === LayerType.RASTER && l.assetId)
    .map((l) => ({
      name: l.name,
      assetId: l.assetId!,
      assetName: getBasename(l.name),
    }));

  const thematicItems = selectedLayers
    .filter((l) => l.layerType === LayerType.THEMATIC && l.mapConfig)
    .map((l) => ({
      name: l.name,
      assetId: l.assetId || l.mapConfig?.id,
      assetName: l.mapConfig?.name || getBasename(l.name),
      mapConfig: l.mapConfig
    }));

  const hasContent =
    vectorItems.length > 0 ||
    rasterItems.length > 0 ||
    thematicItems.length > 0;

  if (!hasContent) return null;

  return (
    <div className="z-20 absolute bottom-4 left-4 bg-white/90 rounded-md shadow-md w-[220px] overflow-hidden text-sm">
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

      <div
        className={`transition-all duration-150 ease-in-out ${collapsed
          ? "max-h-0 p-0 opacity-0"
          : "max-h-50 overflow-y-auto p-2.5 opacity-100"
          }`}
      >
        {/* Vector Layers */}
        {vectorItems.map((v) => {
          const colorIndex = selectedLayers.findIndex(
            (l) => l.assetId === v.assetId
          );
          const defaultColor = getColorForLayer(colorIndex);
          const customStyle = layerStyles[v.assetId] || {};
          const firstMeta = (vectorLayersMetadata[v.assetId] || [])[0];
          const geometryType = firstMeta ? resolveGeometryType(firstMeta) : "";
          const isPoint = geometryType === "Point" || geometryType === "MultiPoint";
          const isLineOnly = (geometryType === "LineString" || geometryType === "MultiLineString");
          const baseColor = customStyle.fillColor || defaultColor;
          const fillColor = isPoint
            ? (customStyle.markerColor || baseColor)
            : isLineOnly
            ? (customStyle.strokeColor || baseColor)
            : baseColor;

          return (
            <div key={`vector-${v.assetId}`} className="mb-1.5 flex items-center justify-between gap-1.5 group">
              <div className="flex items-center gap-1.5 min-w-0">
                <div
                  className="w-3 h-3 inline-block flex-shrink-0 rounded-sm shadow-sm border border-gray-200"
                  style={{ backgroundColor: fillColor }}
                />
                <div
                  className="font-medium text-[11px] truncate"
                  title={v.displayName}
                >
                  {v.displayName}
                </div>
              </div>
              <div className="flex-shrink-0">
                <SymbologyEditor
                  assetId={v.assetId}
                  defaultColor={defaultColor}
                  geometryTypes={(vectorLayersMetadata[v.assetId] || []).map(resolveGeometryType)}
                />
              </div>
            </div>
          );
        })}

        {/* Raster Layers */}
        {rasterItems.map((r) => (
          <div key={`raster-${r.assetId}`} className="mb-1.5 flex items-center gap-1.5">
            <img
              src={rasterGrid}
              alt="Raster legend"
              className="w-3 h-3 inline-block flex-shrink-0"
            />
            <div
              className="font-medium text-[11px] truncate"
              title={r.assetName}
            >
              {r.assetName}
            </div>
          </div>
        ))}

        {/* Thematic (MapLibre) Layers */}
        {thematicItems.map((t) => {
          const { legend } = t.mapConfig || {};
          if (!legend) return null;
          const legendKey = String(t.assetId || t.mapConfig?.id || t.name);
          const isExpanded = expandedLegends[legendKey] === true;
          const items = Array.isArray(legend.items) ? legend.items : [];
          const visibleItems = isExpanded ? items : items.slice(0, 6);
          const hiddenCount = Math.max(0, items.length - visibleItems.length);

          return (
            <div key={`thematic-${t.assetId}`} className="mb-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="font-semibold text-xs truncate" title={t.assetName}>
                  {t.assetName}
                </div>
                {t.mapConfig && (
                  <ThematicStyleEditor mapConfig={t.mapConfig} sessionId={sessionId} />
                )}
              </div>

              {/* Categorical legend */}
              {legend.type === "categorical" &&
                visibleItems.map((item: any) => (
                  <div
                    key={item.label}
                    className="flex items-center mb-1 gap-1.5"
                  >
                    <span
                      className="w-3 h-3 inline-block"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs truncate">{item.label}</span>
                  </div>
                ))}

              {/* Binned legend */}
              {legend.type === "binned" &&
                visibleItems.map(
                  (item: { range: number[]; color: string }, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center mb-1 gap-1.5"
                    >
                      <span
                        className="w-3 h-3 inline-block"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-xs truncate">
                        {(typeof item.range[0] === "number" ? item.range[0].toFixed(2) : item.range[0])} –{" "}
                        {(typeof item.range[1] === "number" ? item.range[1].toFixed(2) : item.range[1])}
                      </span>
                    </div>
                  )
                )}

              {hiddenCount > 0 && (
                <button
                  type="button"
                  className="text-[10px] text-blue-600 hover:text-blue-700 font-semibold mt-1"
                  onClick={() =>
                    setExpandedLegends((prev) => ({ ...prev, [legendKey]: true }))
                  }
                >
                  Show all ({items.length})
                </button>
              )}
              {isExpanded && hiddenCount === 0 && items.length > 6 && (
                <button
                  type="button"
                  className="text-[10px] text-gray-600 hover:text-gray-700 font-semibold mt-1"
                  onClick={() =>
                    setExpandedLegends((prev) => ({ ...prev, [legendKey]: false }))
                  }
                >
                  Collapse
                </button>
              )}

              {/* Gradient legend */}
              {legend.type === "gradient" && Array.isArray(legend.items) && (
                <div className="flex flex-col gap-1">
                  <div
                    className="h-3 w-full rounded"
                    style={{
                      background: `linear-gradient(to right, ${legend.items
                        .map((i: any) => i.color)
                        .join(",")})`,
                    }}
                  />
                  <div className="flex justify-between text-[10px] text-gray-600">
                    <span>
                      {legend.items[0]?.value?.toFixed
                        ? legend.items[0].value.toFixed(2)
                        : legend.items[0]?.value}
                    </span>
                    <span>
                      {legend.items[legend.items.length - 1]?.value?.toFixed
                        ? legend.items[legend.items.length - 1].value.toFixed(2)
                        : legend.items[legend.items.length - 1]?.value}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Legend;
