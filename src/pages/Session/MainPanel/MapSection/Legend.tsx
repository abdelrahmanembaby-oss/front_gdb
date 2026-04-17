import rasterGrid from "@/assets/images/grid.svg";
import {
  selectLayerStyles,
  selectSelectedLayers,
  selectVectorLayersMetadata,
} from "@/redux/slices/mapSlice";
import { getColorForLayerId } from "@/utils/colors";
import { resolveGeometryType } from "@/utils/mapUtils";
import { useState } from "react";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";
import { useSelector } from "react-redux";
import { LayerType } from "@/constants/layerTypes";
import SymbologyEditor from "./Layers/VectorLayers/SymbologyEditor";
import ThematicStyleEditor from "./Layers/ThematicLayers/ThematicStyleEditor";
import { useParams } from "react-router-dom";
import { useRasterLayerData } from "./hooks/useRasterLayerData";

const Legend: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedLegends, setExpandedLegends] = useState<Record<string, boolean>>({});
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const layerStyles = useSelector(selectLayerStyles);
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);

  const toRgba = (color: any): string | null => {
    if (!Array.isArray(color) || color.length < 3) return null;
    const [r, g, b, a = 255] = color;
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a / 255))})`;
  };

  const applyOpacity = (color: string, opacity: number) => {
    if (!color) return "transparent";
    const hex = color.trim();
    if (hex.startsWith("#")) {
      const raw = hex.slice(1);
      const expanded = raw.length === 3
        ? raw.split("").map(c => c + c).join("")
        : raw.length === 4
        ? raw.split("").map(c => c + c).join("")
        : raw;
      if (expanded.length === 6 || expanded.length === 8) {
        const r = parseInt(expanded.slice(0, 2), 16);
        const g = parseInt(expanded.slice(2, 4), 16);
        const b = parseInt(expanded.slice(4, 6), 16);
        const aFromHex = expanded.length === 8 ? parseInt(expanded.slice(6, 8), 16) / 255 : 1;
        const a = Math.max(0, Math.min(1, opacity * aFromHex));
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      }
    }
    return color;
  };

  const buildRasterLegendItems = (colormap: any) => {
    if (!colormap || typeof colormap === "string") return [];
    if (Array.isArray(colormap)) {
      return colormap
        .map((entry: any, idx: number) => {
          if (!Array.isArray(entry) || entry.length < 2) return null;
          const [range, color] = entry;
          if (!Array.isArray(range) || range.length < 2) return null;
          const css = toRgba(color);
          if (!css) return null;
          return { key: `r-${idx}`, label: `${range[0]} – ${range[1]}`, color: css };
        })
        .filter(Boolean) as Array<{ key: string; label: string; color: string }>;
    }
    if (typeof colormap === "object") {
      return Object.entries(colormap)
        .map(([label, color]) => {
          const css = toRgba(color);
          if (!css) return null;
          return { key: `c-${label}`, label: String(label), color: css };
        })
        .filter(Boolean) as Array<{ key: string; label: string; color: string }>;
    }
    return [];
  };

  const vectorItems = selectedLayers
    .map((l, originalIndex) => ({ ...l, originalIndex }))
    .filter((l) => l.layerType === LayerType.VECTOR && l.assetId)
    .map((l) => ({
      name: l.name,
      assetId: l.assetId!,
      assetName: l.name,
      displayName: l.name,
      originalIndex: l.originalIndex,
    }));

  const rasterItems = selectedLayers
    .filter((l) => l.layerType === LayerType.RASTER && l.assetId);

  const { rasterData } = useRasterLayerData({
    sessionId,
    rasterLayers: rasterItems,
    enabled: !!sessionId,
  });

  const rasterLegendItems = rasterData.map((r) => ({
    name: r.name,
    assetId: r.assetId,
    assetName: r.name,
    metadata: r.metadata,
  }));

  const thematicItems = selectedLayers
    .filter((l) => l.layerType === LayerType.THEMATIC && l.mapConfig)
    .map((l) => ({
      name: l.name,
      assetId: l.assetId || l.mapConfig?.id,
      assetName: l.mapConfig?.name || l.name,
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
          const defaultColor = getColorForLayerId(v.assetId, v.originalIndex);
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
          const showFill = customStyle.showFill !== undefined ? customStyle.showFill : true;
          const showStroke = customStyle.showStroke !== undefined ? customStyle.showStroke : true;
          const showMarkers = customStyle.showMarkers !== undefined ? customStyle.showMarkers : true;
          const fillOpacity = customStyle.fillOpacity !== undefined ? customStyle.fillOpacity : 0.4;
          const markerOpacity = customStyle.markerOpacity !== undefined ? customStyle.markerOpacity : 1;
          const strokeWidth = customStyle.strokeWidth !== undefined ? customStyle.strokeWidth : 1;
          const strokeColor = customStyle.strokeColor || baseColor;
          const borderWidth = showStroke ? Math.max(1, Math.min(2, Math.round(strokeWidth))) : 0;
          const borderStyle = borderWidth > 0 ? `${borderWidth}px solid ${strokeColor}` : "none";
          const previewFill = showFill ? applyOpacity(fillColor, fillOpacity) : "transparent";
          const previewMarker = showMarkers ? applyOpacity(customStyle.markerColor || baseColor, markerOpacity) : "transparent";

          return (
            <div key={`vector-${v.assetId}`} className="mb-1.5 flex items-center justify-between gap-1.5 group">
              <div className="flex items-center gap-1.5 min-w-0">
                <div
                  className={`inline-block flex-shrink-0 shadow-sm ${isPoint ? "rounded-full" : "rounded-sm"}`}
                  style={
                    isLineOnly
                      ? {
                          width: 14,
                          height: 2,
                          backgroundColor: showStroke ? strokeColor : "transparent",
                          borderRadius: 2,
                        }
                      : isPoint
                      ? {
                          width: 10,
                          height: 10,
                          backgroundColor: previewMarker,
                          border: borderStyle,
                        }
                      : {
                          width: 12,
                          height: 12,
                          backgroundColor: previewFill,
                          border: borderStyle,
                        }
                  }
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
        {rasterLegendItems.map((r) => {
          return (
            <div key={`raster-${r.assetId}`} className="mb-2">
              <div className="flex items-center gap-1.5">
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
            </div>
          );
        })}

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
