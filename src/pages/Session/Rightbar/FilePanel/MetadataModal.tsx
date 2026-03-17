import {
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
} from "@heroui/react";
import React from "react";
import type { SessionFile } from "../../../../types/session.types";
import { getBasename } from "../../../../utils/files";
import { parseGdbLayerName } from "../../../../utils/gdb";

interface MetadataModalProps {
  file: SessionFile | null;
  isOpen: boolean;
  onClose: () => void;
}

const MetadataModal: React.FC<MetadataModalProps> = ({ file, isOpen, onClose }) => {
  if (!file) return null;

  const meta = file.metadata || {};
  const lineageMeta = {
    is_logical: file.is_logical ?? null,
    asset_role: file.asset_role ?? null,
    root_asset_id: file.root_asset_id ?? null,
    parent_asset_id: file.parent_asset_id ?? null,
    container_asset_id: file.container_asset_id ?? null,
  };
  
  // Helpers to extract specific sections
  const rasterFacts = meta.raster_facts ?? {};
  const bounds = Array.isArray(rasterFacts.bounds_wgs84) && rasterFacts.bounds_wgs84.length === 4
    ? rasterFacts.bounds_wgs84
    : (Array.isArray(meta.bounds_wgs84) && meta.bounds_wgs84.length === 4 ? meta.bounds_wgs84 : null);
  const schemaFields = meta.schema && typeof meta.schema === "object"
    ? Object.entries(meta.schema).map(([name, type]) => ({ name, type }))
    : [];
  const rawFields = Array.isArray(meta.fields) ? meta.fields : [];
  const fields = (schemaFields.length > 0 ? schemaFields : rawFields).filter((f: any) => {
    const name = typeof f === 'string' ? f : f.name;
    return !["geometry_bbox", "bbox", "griidai_fid"].includes(name);
  });
  const bands = Array.isArray(meta.bands) ? meta.bands : [];
  const colormap = meta.visuals?.colormap ?? null;
  const colormapEntries: Array<[string, any]> = colormap
    ? Array.isArray(colormap)
      ? colormap.map((value, idx) => [String(idx), value])
      : Object.entries(colormap)
    : [];
  const colormapPreview = colormapEntries.slice(0, 12);
  const rasterFactsEntries = Object.entries(rasterFacts)
    .filter(([key, value]) => value !== null && value !== undefined)
    .filter(([key]) => key !== "bounds_wgs84")
    .map(([key, value]) => [key, value]);
  const formatValue = (value: any) => {
    if (Array.isArray(value)) {
      const formatted = value.map(v => (typeof v === "number" ? v.toFixed(6) : String(v)));
      return formatted.join(", ");
    }
    if (typeof value === "number") {
      return Number.isInteger(value) ? String(value) : value.toFixed(6);
    }
    return String(value);
  };
  
  // Filter out keys that are handled in specific sections or are internal/technical
  const ignoredKeys = [
    "bounds",
    "bounds_wgs84",
    "raster_facts",
    "visuals",
    "definition",
    "fields", 
    "schema",
    "bands",
    "file_facts",
    "raw_metadata",
    "capabilities", 
    "resolved_sql", 
    "sql_query", 
    "all_geom_cols", 
    "join_field",
    "geom_col",
    "layer_name",
    "asset_role",
    "is_container",
    "is_logical",
    "root_asset_id",
    "parent_asset_id",
    "container_asset_id",
    "secondary_asset_ids",
    "has_custom_geometry",
    "maplibre_filter",
    "sample_row",
    "geometry_bbox",
    "bbox"
  ];
  const generalInfo = Object.entries({
    ...meta,
    ...lineageMeta,
  }).filter(([key, value]) => !ignoredKeys.includes(key) && value !== null && value !== undefined);
  const displayName = file?.name ? parseGdbLayerName(file.name)?.layer ?? getBasename(file.name) : null;

  return (
    <Modal scrollBehavior="inside" isOpen={isOpen} onClose={onClose} size="3xl">
      <ModalContent className="p-2">
        <ModalHeader className="pb-0">
          <div className="flex flex-col">
            <h3 className="text-lg font-bold text-slate-800">
              {file?.name ? parseGdbLayerName(file.name)?.layer ?? getBasename(file.name) : "Asset Properties"}
            </h3>
          </div>
        </ModalHeader>
        <ModalBody className="py-4 gap-6">
          
          {/* Section: General Info */}
          <section>
            <h4 className="text-[11px] font-bold text-blue-600 uppercase tracking-widest mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
              General Information
            </h4>
            <div className="grid grid-cols-2 gap-x-8 gap-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
              {(displayName || generalInfo.length > 0) ? (
                <>
                  {displayName && (
                    <div className="flex justify-between items-start py-1 border-b border-slate-100 gap-4">
                      <span className="text-xs font-semibold text-slate-500 capitalize shrink-0">name</span>
                      <span className="text-xs font-mono text-slate-800 break-all text-right">{displayName}</span>
                    </div>
                  )}
                  {generalInfo.map(([key, value]) => (
                  <div key={key} className="flex justify-between items-start py-1 border-b border-slate-100 last:border-0 gap-4">
                    <span className="text-xs font-semibold text-slate-500 capitalize shrink-0">{key.replace(/_/g, ' ')}</span>
                    <span className="text-xs font-mono text-slate-800 break-all text-right">{String(value)}</span>
                  </div>
                  ))}
                </>
              ) : rasterFactsEntries.length > 0 ? (
                <div className="flex justify-between items-start py-1 gap-4">
                  <span className="text-xs font-semibold text-slate-500">kind</span>
                  <span className="text-xs font-mono text-slate-800">raster</span>
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">No general info available</p>
              )}
            </div>
          </section>

          {/* Section: Extent / Bounds */}
          {bounds && (
            <section>
              <h4 className="text-[11px] font-bold text-emerald-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                Extent (WGS84)
              </h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50/50 p-3 rounded-xl border border-slate-100 flex flex-col items-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Longitude Range</span>
                  <span className="text-xs font-mono text-slate-800 mt-1">
                    {bounds[0].toFixed(6)} to {bounds[2].toFixed(6)}
                  </span>
                </div>
                <div className="bg-slate-50/50 p-3 rounded-xl border border-slate-100 flex flex-col items-center">
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Latitude Range</span>
                  <span className="text-xs font-mono text-slate-800 mt-1">
                    {bounds[1].toFixed(6)} to {bounds[3].toFixed(6)}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Section: Raster Facts (Raster Only) */}
          {rasterFactsEntries.length > 0 && (
            <section>
              <h4 className="text-[11px] font-bold text-amber-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                Raster Facts
              </h4>
              <div className="grid grid-cols-2 gap-x-8 gap-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                {rasterFactsEntries.map(([key, value]) => (
                  <div key={key} className="flex justify-between items-start py-1 border-b border-slate-100 last:border-0 gap-4">
                    <span className="text-xs font-semibold text-slate-500 capitalize shrink-0">{key.replace(/_/g, ' ')}</span>
                    <span
                      className="text-xs font-mono text-slate-800 text-right whitespace-nowrap"
                      title={formatValue(value)}
                    >
                      {formatValue(value)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Section: Raster Bands (Raster Only) */}
          {bands.length > 0 && (
            <section>
              <h4 className="text-[11px] font-bold text-indigo-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                Raster Bands ({bands.length})
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 font-bold text-slate-600">Band</th>
                      <th className="px-4 py-2 font-bold text-slate-600">Type</th>
                      <th className="px-4 py-2 font-bold text-slate-600">Description</th>
                      <th className="px-4 py-2 font-bold text-slate-600 text-right">Min</th>
                      <th className="px-4 py-2 font-bold text-slate-600 text-right">Max</th>
                      <th className="px-4 py-2 font-bold text-slate-600 text-right">Mean</th>
                      <th className="px-4 py-2 font-bold text-slate-600 text-right">Std</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bands.map((b, i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2 font-bold text-slate-700">{b.band}</td>
                        <td className="px-4 py-2 font-mono text-slate-500">{b.type}</td>
                        <td className="px-4 py-2 text-slate-600">{b.description || "—"}</td>
                        <td className="px-4 py-2 font-mono text-slate-500 text-right">{b.stats?.min ?? "—"}</td>
                        <td className="px-4 py-2 font-mono text-slate-500 text-right">{b.stats?.max ?? "—"}</td>
                        <td className="px-4 py-2 font-mono text-slate-500 text-right">{b.stats?.mean ?? "—"}</td>
                        <td className="px-4 py-2 font-mono text-slate-500 text-right">{b.stats?.stddev ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section: Colormap (Raster Only) */}
          {colormap && (
            <section>
              <h4 className="text-[11px] font-bold text-indigo-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                Colormap
              </h4>
              <div className="grid grid-cols-2 gap-x-8 gap-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                <div className="flex justify-between items-start py-1 border-b border-slate-100 last:border-0 gap-4">
                  <span className="text-xs font-semibold text-slate-500 capitalize shrink-0">entries</span>
                  <span className="text-xs font-mono text-slate-800 break-all text-right">
                    {Array.isArray(colormap) ? colormap.length : Object.keys(colormap || {}).length}
                  </span>
                </div>
                {colormapPreview.map(([key, value]) => {
                  const rgba = Array.isArray(value)
                    ? value
                    : value && typeof value === "object"
                      ? [value.r, value.g, value.b, value.a ?? 255]
                      : null;
                  const swatch = rgba ? `rgba(${rgba[0]}, ${rgba[1]}, ${rgba[2]}, ${(rgba[3] ?? 255) / 255})` : "#cbd5e1";
                  return (
                    <div key={key} className="flex justify-between items-center py-1 border-b border-slate-100 last:border-0 gap-4">
                      <span className="text-xs font-mono text-slate-700">{key}</span>
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded border border-slate-200" style={{ backgroundColor: swatch }} />
                        <span className="text-[10px] font-mono text-slate-500">
                          {rgba ? `${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3] ?? 255}` : "—"}
                        </span>
                      </div>
                    </div>
                  );
                })}
                {colormapEntries.length > colormapPreview.length && (
                  <div className="flex justify-between items-start py-1 gap-4">
                    <span className="text-xs text-slate-400 italic">
                      +{colormapEntries.length - colormapPreview.length} more entries
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Section: Attributes / Fields (Vector Only) */}
          {fields.length > 0 && (
            <section>
              <h4 className="text-[11px] font-bold text-purple-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-600" />
                Attributes Schema ({fields.length})
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 font-bold text-slate-600">Field Name</th>
                      <th className="px-4 py-2 font-bold text-slate-600">Data Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {fields.map((f, i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2 font-medium text-slate-700 font-mono">{typeof f === 'string' ? f : f.name}</td>
                        <td className="px-4 py-2">
                          <span className="px-2 py-0.5 bg-slate-200/50 text-slate-500 rounded text-[10px] font-bold uppercase tracking-tight">
                            {typeof f === 'string' ? 'unknown' : f.type}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

        </ModalBody>
      </ModalContent>
    </Modal>
  );
};

export default MetadataModal;
