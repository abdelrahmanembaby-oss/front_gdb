import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FiX } from "react-icons/fi";
import type { SessionFile } from "../../../../types/session.types";
import { getBasename } from "../../../../utils/files";

interface MetadataPanelProps {
  file: SessionFile | null;
  isOpen: boolean;
  onClose: () => void;
}

const MetadataPanel: React.FC<MetadataPanelProps> = ({ file, isOpen, onClose }) => {
  if (!file && !isOpen) return null;

  const meta = file?.metadata || {};
  const lineageMeta = file ? {
    is_logical: file.is_logical ?? null,
    asset_role: file.asset_role ?? null,
    root_asset_id: file.root_asset_id ?? null,
    parent_asset_id: file.parent_asset_id ?? null,
    container_asset_id: file.container_asset_id ?? null,
  } : {};
  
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
  const derivedBandsCount =
    (file?.is_logical && rasterFacts?.bands_count && bands.length === 0)
      ? rasterFacts.bands_count
      : null;
  
  const rasterFactsEntries = Object.entries(rasterFacts)
    .filter(([key, value]) => value !== null && value !== undefined)
    .filter(([key]) => !["bounds_wgs84", "width", "height"].includes(key))
    .map(([key, value]) => [key, value]);

  // Add combined dimensions if both exist
  if (rasterFacts.width && rasterFacts.height) {
    rasterFactsEntries.unshift(["dimensions", `${rasterFacts.width} x ${rasterFacts.height}`]);
  }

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
  
  const ignoredKeys = [
    "bounds", "bounds_wgs84", "raster_facts", "visuals", "definition", 
    "schema", "bands", "file_facts", "raw_metadata",
    "join_field", "geom_col",
    "layer_name", "asset_role", "is_logical", "root_asset_id",
    "parent_asset_id", "container_asset_id",
    "sample_row", "geometry_bbox", "bbox", "dtypes"
  ];

  const generalInfo = Object.entries({
    ...meta,
    ...lineageMeta,
  }).filter(([key, value]) => !ignoredKeys.includes(key) && value !== null && value !== undefined);
  
  const displayName = file?.name ? getBasename(file.name) : null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="absolute bottom-0 left-0 right-0 h-1/2 bg-white border-t border-gray-200 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] z-50 flex flex-col rounded-t-2xl"
        >
          {/* Header */}
          <div className="flex justify-between items-center px-5 py-3 border-b border-gray-50 shrink-0">
            <div className="flex flex-col min-w-0">
              <h3 className="text-sm font-bold text-slate-800 truncate">
                {displayName || "Asset Properties"}
              </h3>
              <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Metadata</span>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
            >
              <FiX size={18} />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">
            
            {/* Section: General Info */}
            <section>
              <h4 className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                <span className="w-1 h-1 rounded-full bg-blue-600" />
                General
              </h4>
              <div className="space-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                {(displayName || generalInfo.length > 0) ? (
                  <>
                    {displayName && (
                      <div className="flex justify-between items-start gap-4">
                        <span className="text-[11px] font-semibold text-slate-500 capitalize shrink-0">name</span>
                        <span className="text-[11px] font-mono text-slate-800 break-all text-right">{displayName}</span>
                      </div>
                    )}
                    {generalInfo.map(([key, value]) => (
                      <div key={key} className="flex justify-between items-start gap-4">
                        <span className="text-[11px] font-semibold text-slate-500 capitalize shrink-0">{key.replace(/_/g, ' ')}</span>
                        <span className="text-[11px] font-mono text-slate-800 break-all text-right">{String(value)}</span>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">No general info available</p>
                )}
              </div>
            </section>

            {/* Section: Raster Facts */}
            {rasterFactsEntries.length > 0 && (
              <section>
                <h4 className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-amber-600" />
                  Raster
                </h4>
                <div className="space-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                  {rasterFactsEntries.map(([key, value]) => (
                    <div key={key} className="grid grid-cols-[minmax(0,120px)_1fr] items-start gap-4">
                      <span className="text-[11px] font-semibold text-slate-500 capitalize">
                        {key.replace(/_/g, ' ')}
                      </span>
                      <span
                        className="text-[11px] font-mono text-slate-800 whitespace-normal break-all leading-5"
                        title={formatValue(value)}
                      >
                        {formatValue(value)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Section: Schema */}
            {fields.length > 0 && (
              <section>
                <h4 className="text-[10px] font-bold text-purple-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-purple-600" />
                  Schema ({fields.length})
                </h4>
                <div className="border border-slate-100 rounded-xl overflow-hidden bg-white">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2 font-bold text-slate-500">Field</th>
                        <th className="px-3 py-2 font-bold text-slate-500">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {fields.map((f, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-3 py-2 text-slate-700 font-mono">{typeof f === 'string' ? f : f.name}</td>
                          <td className="px-3 py-2">
                            <span className="text-[9px] font-bold text-slate-400 uppercase">{typeof f === 'string' ? 'unknown' : f.type}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Section: Bands */}
            {bands.length > 0 && (
              <section>
                <h4 className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-amber-600" />
                  Bands ({bands.length})
                </h4>
                <div className="border border-slate-100 rounded-xl overflow-hidden bg-white">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2 font-bold text-slate-500">#</th>
                        <th className="px-3 py-2 font-bold text-slate-500">Type</th>
                        <th className="px-3 py-2 font-bold text-slate-500">Interp</th>
                        <th className="px-3 py-2 font-bold text-slate-500">NoData</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {bands.map((b: any, i: number) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-3 py-2 font-mono text-slate-500">{b.band ?? i + 1}</td>
                          <td className="px-3 py-2 font-mono text-slate-700">{b.type ?? "—"}</td>
                          <td className="px-3 py-2 text-slate-500">{b.colorInterpretation ?? "—"}</td>
                          <td className="px-3 py-2 font-mono text-slate-500">
                            {b.noDataValue != null ? String(b.noDataValue) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {derivedBandsCount && (
              <section>
                <h4 className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-amber-600" />
                  Bands
                </h4>
                <div className="border border-slate-100 rounded-xl bg-white p-3 text-[11px] text-slate-600">
                  Derived output ({derivedBandsCount} band{derivedBandsCount === 1 ? "" : "s"}).
                  Band details are available after materialization.
                </div>
              </section>
            )}

            {/* Section: Extent */}
            {bounds && (
              <section>
                <h4 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-emerald-600" />
                  Extent (WGS84)
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                    <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">Lon</span>
                    <span className="text-[10px] font-mono text-slate-800">
                      {bounds[0].toFixed(4)}, {bounds[2].toFixed(4)}
                    </span>
                  </div>
                  <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                    <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">Lat</span>
                    <span className="text-[10px] font-mono text-slate-800">
                      {bounds[1].toFixed(4)}, {bounds[3].toFixed(4)}
                    </span>
                  </div>
                </div>
              </section>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default MetadataPanel;
