import rasterGrid from "@/assets/images/grid.svg";
import api from "@/axios/Axios";
import {
  selectIsExpanded,
  selectSelectedLayers,
} from "@/redux/slices/mapSlice";
import { getColorForLayer } from "@/utils/colors";
import { getBasename } from "@/utils/files";
import { parseGdbLayerName } from "@/utils/gdb";
import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { LayerType } from "@/constants/layerTypes";

const Legend: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const selectedLayers = useSelector(selectSelectedLayers);
  const isExpanded = useSelector(selectIsExpanded);
  const { id: sessionId } = useParams<{ id: string }>();

  const vectorLayers = selectedLayers.filter((l) => l.layerType === LayerType.VECTOR);
  const rasterLayers = selectedLayers.filter((l) => l.layerType === LayerType.RASTER);

  // Vector queries (cached, won't duplicate)
  const vectorQueries = useQueries({
    queries: vectorLayers.map((layer) => ({
      queryKey: ["vector", layer.name, sessionId],
      queryFn: async () => {
        const gdbInfo = parseGdbLayerName(layer.name);
        const filename = gdbInfo?.gdbPath ?? layer.name;
        const sourceLayer = gdbInfo?.layer;
        try {
          const res = await api.get("/visualizations/pmtiles", {
            params: { filename, layer: sourceLayer, session_id: sessionId },
          });

          if (res.data.is_processing) {
            return null;
          }

          return {
            name: layer.name,
            displayName: gdbInfo?.layer ?? getBasename(layer.name),
          };
        } catch (err) {
          return null;
        }
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.name === layer.name),
      staleTime: Infinity,
      cacheTime: Infinity,
      gcTime: Infinity,
    })),
  });

  // Raster queries (cached, won't duplicate)
  const rasterQueries = useQueries({
    queries: rasterLayers.map((layer) => ({
      queryKey: ["raster", layer.name, sessionId],
      queryFn: async () => {
        try {
          const res = await api.get("/visualizations/cog", {
            params: { filename: layer.name, session_id: sessionId },
          });

          if (res.data.is_processing) {
            return null;
          }

          return {
            name: layer.name,
          };
        } catch (err) {
          return null;
        }
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.name === layer.name),
      staleTime: Infinity,
      cacheTime: Infinity,
      gcTime: Infinity,
    })),
  });



  const vectorItems = vectorQueries
    .map((q) => q.data)
    .filter(
      (d): d is { name: string; displayName: string } =>
        d !== null && d !== undefined
    )
    .map((d) => {
      const fallbackName = getBasename(d.name) || d.name || "Layer";
      const displayName = d.displayName?.trim() || fallbackName;
      return { name: d.name, displayName };
    });

  const rasterItems = rasterQueries
    .map((q) => q.data)
    .filter((d): d is { name: string } => d !== null && d !== undefined)
    .map((d) => ({ name: d.name }));

  const thematicItems = selectedLayers
    .filter((l) => l.layerType === LayerType.THEMATIC && l.mapConfig)
    .map((l) => ({ name: l.name, mapConfig: l.mapConfig }));

  const hasContent =
    vectorItems.length > 0 ||
    rasterItems.length > 0 ||
    thematicItems.length > 0;

  if (!hasContent) return null;

  return (
    <div className="z-20 absolute bottom-4 left-4 bg-white/90 rounded-md shadow-md w-[200px] overflow-hidden text-sm">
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
            (l) => l.name === v.name
          );
          return (
            <div key={v.name} className="mb-1.5 flex items-center gap-1.5">
              <div
                className="w-3 h-3 inline-block flex-shrink-0"
                style={{ backgroundColor: getColorForLayer(colorIndex) }}
              />
              <div
                className="font-medium text-xs truncate"
                title={v.displayName}
              >
                {v.displayName}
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
              title={getBasename(r.name)}
            >
              {getBasename(r.name)}
            </div>
          </div>
        ))}

        {/* Thematic (MapLibre) Layers */}
        {thematicItems.map((t) => {
          const { legend } = t.mapConfig || {};
          if (!legend) return null;

          return (
            <div key={t.name} className="mb-2">
              <div className="font-semibold text-xs mb-1 truncate">
                {getBasename(t.name)}
              </div>

              {/* Categorical legend */}
              {legend.type === "categorical" &&
                Array.isArray(legend.items) &&
                legend.items.map((item: any) => (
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
                Array.isArray(legend.items) &&
                legend.items.map(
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
                        {item.range[0].toFixed(2)} –{" "}
                        {item.range[1].toFixed(2)}
                      </span>
                    </div>
                  )
                )}

              {/* Gradient legend */}
              {legend.type === "gradient" && legend.colors && (
                <div className="flex flex-col gap-1">
                  <div
                    className="h-3 w-full rounded"
                    style={{
                      background: `linear-gradient(to right, ${legend.colors.join(
                        ","
                      )})`,
                    }}
                  />
                  <div className="flex justify-between text-[10px] text-gray-600">
                    <span>
                      {typeof legend.min === "number"
                        ? legend.min.toFixed(2)
                        : legend.min}
                    </span>
                    <span>
                      {typeof legend.max === "number"
                        ? legend.max.toFixed(2)
                        : legend.max}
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
