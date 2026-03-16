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
  const rasterFactsEntries = Object.entries(rasterFacts)
    .filter(([key, value]) => value !== null && value !== undefined)
    .map(([key, value]) => [key, value]);
  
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
    "secondary_asset_ids",
    "has_custom_geometry",
    "maplibre_filter",
    "sample_row",
    "geometry_bbox",
    "bbox"
  ];
  const generalInfo = Object.entries(meta).filter(([key]) => !ignoredKeys.includes(key));

  return (
    <Modal scrollBehavior="inside" isOpen={isOpen} onClose={onClose} size="3xl">
      <ModalContent className="p-2">
        <ModalHeader className="pb-0">
          <div className="flex flex-col">
            <h3 className="text-lg font-bold text-slate-800">
              {file?.name ? parseGdbLayerName(file.name)?.layer ?? getBasename(file.name) : "Asset Properties"}
            </h3>
            <span className="text-[10px] text-slate-400 font-mono tracking-wider">{file.asset_id}</span>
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
              {generalInfo.length > 0 ? (
                generalInfo.map(([key, value]) => (
                  <div key={key} className="flex justify-between items-start py-1 border-b border-slate-100 last:border-0 gap-4">
                    <span className="text-xs font-semibold text-slate-500 capitalize shrink-0">{key.replace(/_/g, ' ')}</span>
                    <span className="text-xs font-mono text-slate-800 break-all text-right">{String(value)}</span>
                  </div>
                ))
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
                    <span className="text-xs font-mono text-slate-800 break-all text-right">{String(value)}</span>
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
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bands.map((b, i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2 font-bold text-slate-700">{b.band}</td>
                        <td className="px-4 py-2 font-mono text-slate-500">{b.type}</td>
                        <td className="px-4 py-2 text-slate-600">{b.description || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
