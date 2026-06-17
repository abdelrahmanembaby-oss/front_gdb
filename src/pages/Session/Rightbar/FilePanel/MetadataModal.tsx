import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FiX } from "react-icons/fi";
import type { SessionFile } from "../../../../types/session.types";
import { getFriendlySchemaTypeLabel } from "../../../../utils/schemaTypes";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
interface MetadataPanelProps {
  file: SessionFile | null;
  isOpen: boolean;
  onClose: () => void;
}

type MetadataRecord = Record<string, unknown>;
type MetadataEntry = [string, unknown];

const isRecord = (value: unknown): value is MetadataRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const humanizeKey = (key: string) =>
  key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

const formatBytes = (value: unknown) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes)) return null;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(unitIndex === 0 ? 0 : 2)} ${units[unitIndex]}`;
};

const formatMetadataValue = (value: unknown): string => {
  if (value === null || value === undefined) return "-";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(6);
  }
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    if (value.length === 0) return "-";
    if (value.every((item) => !isRecord(item) && !Array.isArray(item))) {
      return value.map((item) => formatMetadataValue(item)).join(", ");
    }
    return JSON.stringify(value, null, 2);
  }
  if (isRecord(value)) {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
};

const compactEntries = (entries: MetadataEntry[]) =>
  entries.filter(([, value]) => value !== null && value !== undefined && value !== "");

const MetadataRows: React.FC<{ entries: MetadataEntry[] }> = ({ entries }) => (
  <div className="space-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
    {compactEntries(entries).map(([key, value]) => {
      const formatted = formatMetadataValue(value);
      const isMultiline = formatted.includes("\n") || formatted.length > 80;
      return (
        <div key={key} className="grid grid-cols-[minmax(0,112px)_1fr] items-start gap-3">
          <span className="text-[11px] font-semibold text-slate-500 shrink-0">
            {humanizeKey(key)}
          </span>
          <span
            className={`text-[11px] font-mono text-slate-800 text-right break-words ${
              isMultiline ? "whitespace-pre-wrap leading-5" : ""
            }`}
            title={formatted}
          >
            {formatted}
          </span>
        </div>
      );
    })}
  </div>
);

type ContainerManifestData = {
  container_type?: string | null;
  processing_status?: string | null;
  child_count?: number;
  usable_child_count?: number;
  failed_child_count?: number;
  metadata_only_count?: number;
  action_required_count?: number;
  vector_child_count?: number;
  raster_child_count?: number;
  table_child_count?: number;
  advanced_metadata_count?: number;
  hierarchy_groups?: MetadataRecord[];
  domains?: MetadataRecord[];
  subtypes?: MetadataRecord[];
  relationships?: MetadataRecord[];
  attachments?: MetadataRecord[];
  spatial_refs?: MetadataRecord[];
  internal_system_tables?: MetadataRecord[];
  raster_support?: MetadataRecord[];
  runtime_capabilities?: MetadataRecord;
  rebuild_support?: MetadataRecord;
  manifest?: MetadataRecord[];
};

const isContainerAsset = (file: SessionFile | null) => {
  if (!file) return false;
  return file.asset_role === "container" || Boolean(file.metadata?.container_type && !file.container_asset_id);
};

const getRecordTitle = (record: MetadataRecord, fallback: string) => {
  const value =
    record.name ??
    record.Name ??
    record.display_name ??
    record.source_layer_name ??
    record.source_display_name ??
    record.layer_name ??
    record.path ??
    record.uuid ??
    fallback;
  return formatMetadataValue(value);
};

const RecordListSection: React.FC<{
  title: string;
  color: string;
  records: MetadataRecord[];
  emptyText?: string;
  fields?: string[];
}> = ({ title, color, records, emptyText, fields }) => {
  if (!records.length && !emptyText) return null;

  return (
    <section>
      <h4 className={`text-[10px] font-bold ${color} uppercase tracking-widest mb-3 flex items-center gap-2`}>
        <span className="w-1 h-1 rounded-full bg-current" />
        {title}{records.length > 0 ? ` (${records.length})` : ""}
      </h4>
      {records.length === 0 ? (
        <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 text-[11px] text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-2">
          {records.slice(0, 50).map((record, index) => {
            const visibleFields = fields || Object.keys(record).filter((key) => key !== "name" && key !== "Name").slice(0, 4);
            return (
              <div key={`${title}-${index}`} className="rounded-xl border border-slate-100 bg-white p-3">
                <div className="truncate text-[11px] font-bold text-slate-700" title={getRecordTitle(record, `${title} ${index + 1}`)}>
                  {getRecordTitle(record, `${title} ${index + 1}`)}
                </div>
                <div className="mt-2 grid grid-cols-1 gap-1.5">
                  {visibleFields
                    .filter((key) => record[key] !== null && record[key] !== undefined && record[key] !== "")
                    .map((key) => (
                      <div key={key} className="grid grid-cols-[minmax(0,96px)_1fr] gap-2">
                        <span className="truncate text-[10px] font-semibold text-slate-400">{humanizeKey(key)}</span>
                        <span className="truncate text-right text-[10px] font-mono text-slate-600" title={formatMetadataValue(record[key])}>
                          {formatMetadataValue(record[key])}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            );
          })}
          {records.length > 50 && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-center text-[10px] text-slate-400">
              Showing first 50 of {records.length.toLocaleString()} records
            </div>
          )}
        </div>
      )}
    </section>
  );
};

const MetadataPanel: React.FC<MetadataPanelProps> = ({ file, isOpen, onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const shouldLoadContainerManifest = Boolean(isOpen && file?.asset_id && sessionId && isContainerAsset(file));
  const { data: containerManifest } = useQuery<ContainerManifestData>({
    queryKey: ["container-manifest", sessionId, file?.asset_id],
    queryFn: async () => {
      const { data } = await api.get("/files/container-manifest", {
        params: { session_id: sessionId, asset_id: file?.asset_id },
      });
      return data;
    },
    enabled: shouldLoadContainerManifest,
  });

  if (!file && !isOpen) return null;

  const meta = file?.metadata || {};
  const rasterFacts = meta.raster_facts ?? {};

  // Bounds
  const boundsWgs84 = Array.isArray(meta.bounds_wgs84) && meta.bounds_wgs84.length === 4
    ? meta.bounds_wgs84
    : (Array.isArray(rasterFacts.bounds_wgs84) && rasterFacts.bounds_wgs84.length === 4 ? rasterFacts.bounds_wgs84 : null);
  const boundsNative = Array.isArray(meta.bounds) && meta.bounds.length === 4 ? meta.bounds : null;

  // CRS
  const crsCode: string | null = meta.crs ?? null;
  const crsName: string | null = meta.crs_name ?? null;
  const crsType: "geographic" | "projected" | null = meta.crs_type ?? null;
  const crsUnit = crsType === "projected" ? "m" : crsType === "geographic" ? "°" : null;

  // 3D geometry
  const geometryTypes: string[] = Array.isArray(meta.geometry_types) ? meta.geometry_types : [];
  const has3D = geometryTypes.some((t: string) => t.includes(" Z") || t.endsWith("Z"));

  // Schema Resolution (Ordered List)
  const fields = (() => {
    const enrichedFields = Array.isArray(meta.fields) ? meta.fields : [];
    if (enrichedFields.length > 0) {
      return enrichedFields.map((item: any) => ({
        name: item.name || "unknown",
        type: item.type || "unknown",
        esri_type: item.esri_type,
        domain: item.domain,
      }));
    }
    const s = meta.schema;
    if (Array.isArray(s)) {
      return s.map((item: any) => ({
        name: item.name || "unknown",
        type: item.type || "unknown"
      }));
    }
    // Minimal fallback for legacy dictionary assets
    if (s && typeof s === "object") {
      return Object.entries(s).map(([name, type]) => ({ name, type: String(type) }));
    }
    return [];
  })().filter((f: any) => !["geometry_bbox", "bbox", "griidai_fid"].includes(f.name));

  const bands = Array.isArray(meta.bands) ? meta.bands : [];
  
  const rasterFactsEntries = Object.entries(rasterFacts)
    .filter(([key, value]) => value !== null && value !== undefined)
    .filter(([key]) => !["bounds_wgs84", "width", "height", "bands_count"].includes(key))
    .map(([key, value]) => [key, value]);

  // Add consolidated stats to the top of raster facts
  if (rasterFacts.bands_count) {
    rasterFactsEntries.unshift(["bands count", rasterFacts.bands_count]);
  }
  if (rasterFacts.width && rasterFacts.height) {
    rasterFactsEntries.unshift(["dimensions", `${rasterFacts.width} x ${rasterFacts.height}`]);
  }

  const formatValue = formatMetadataValue;
  
  const ignoredKeys = [
    "bounds", "bounds_wgs84", "raster_facts", "visuals",
    "schema", "bands", "file_facts", "raw_metadata", "fields",
    "join_field", "geom_col", "geometry_type", "geometry_types",
    "layer_name", "asset_role", "root_asset_id",
    "parent_asset_id", "container_asset_id", "feature_count",
    "sample_row", "geometry_bbox", "bbox", "dtypes", "src_geom_col",
    "crs", "crs_name", "crs_type", "tile_runtime", "tile_zoom_policy",
    "delta_layer", "container_manifest", "container_hierarchy_groups",
    "filegdb_metadata", "raster_support", "container_raster_support",
    "container_processing_status", "container_child_count",
    "container_usable_child_count", "container_failed_child_count",
    "container_metadata_only_count", "container_action_required_child_count",
    "container_vector_child_count", "container_raster_child_count",
    "container_table_child_count", "container_advanced_metadata_count",
    "table_layer_count", "filegdb_layer_count", "filegdb_table_count",
    "filegdb_feature_class_count", "filegdb_catalog_metadata_count",
    "filegdb_missing_crs_count", "container_runtime_capabilities",
    "container_rebuild_support", "attachment_manifest",
  ];

  const generalInfo = Object.entries({
    ...meta,
    asset_role: file?.asset_role,
  }).filter(([key, value]) => !ignoredKeys.includes(key) && value !== null && value !== undefined);

  if (meta.feature_count !== undefined) {
    generalInfo.unshift(["feature count", meta.feature_count.toLocaleString()]);
  }
  if (geometryTypes.length > 0) {
    const label = has3D ? geometryTypes.join(", ") : geometryTypes.join(", ");
    generalInfo.push(["geometry types", label]);
  }
  
  const displayName = file?.display_name || file?.name || null;
  const isStructuredContainer = isContainerAsset(file);
  const fallbackFileGdbMetadata = isRecord(meta.filegdb_metadata) ? meta.filegdb_metadata : {};
  const containerDomains = containerManifest?.domains || (Array.isArray(fallbackFileGdbMetadata.domains) ? fallbackFileGdbMetadata.domains.filter(isRecord) : []);
  const containerSubtypes = containerManifest?.subtypes || (Array.isArray(fallbackFileGdbMetadata.subtypes) ? fallbackFileGdbMetadata.subtypes.filter(isRecord) : []);
  const containerRelationships = containerManifest?.relationships || (Array.isArray(fallbackFileGdbMetadata.relationships) ? fallbackFileGdbMetadata.relationships.filter(isRecord) : []);
  const containerAttachments = containerManifest?.attachments || (Array.isArray(fallbackFileGdbMetadata.attachments) ? fallbackFileGdbMetadata.attachments.filter(isRecord) : []);
  const containerSpatialRefs = containerManifest?.spatial_refs || (Array.isArray(fallbackFileGdbMetadata.spatial_refs) ? fallbackFileGdbMetadata.spatial_refs.filter(isRecord) : []);
  const containerSystemTables = containerManifest?.internal_system_tables || [];
  const containerRasterSupport = containerManifest?.raster_support || (Array.isArray(meta.container_raster_support) ? meta.container_raster_support.filter(isRecord) : []);
  const containerGroups = containerManifest?.hierarchy_groups || (Array.isArray(meta.container_hierarchy_groups) ? meta.container_hierarchy_groups.filter(isRecord) : []);
  const containerRuntimeCapabilities = containerManifest?.runtime_capabilities || (isRecord(meta.container_runtime_capabilities) ? meta.container_runtime_capabilities : {});
  const containerRebuildSupport = containerManifest?.rebuild_support || (isRecord(meta.container_rebuild_support) ? meta.container_rebuild_support : {});
  const attachmentFiles = Array.isArray(meta.attachment_manifest) ? meta.attachment_manifest.filter(isRecord) : [];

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
                        <span className="text-[11px] font-mono text-slate-800 break-all text-right flex items-center gap-1.5 justify-end flex-wrap">
                          {formatValue(value)}
                          {key === "geometry types" && has3D && (
                            <span className="text-[9px] font-bold bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded-full">3D</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">No general info available</p>
                )}
              </div>
            </section>

            {/* Section: Structured Container */}
            {isStructuredContainer && (
              <>
                <section>
                  <h4 className="text-[10px] font-bold text-cyan-700 uppercase tracking-widest mb-3 flex items-center gap-2">
                    <span className="w-1 h-1 rounded-full bg-cyan-700" />
                    Container Inventory
                  </h4>
                  <MetadataRows
                    entries={[
                      ["type", containerManifest?.container_type || meta.container_type || file?.file_format],
                      ["processing status", containerManifest?.processing_status || meta.container_processing_status || file?.status],
                      ["children", containerManifest?.child_count ?? meta.container_child_count],
                      ["vectors", containerManifest?.vector_child_count ?? meta.container_vector_child_count],
                      ["rasters", containerManifest?.raster_child_count ?? meta.container_raster_child_count],
                      ["tables", containerManifest?.table_child_count ?? meta.container_table_child_count],
                      ["usable", containerManifest?.usable_child_count ?? meta.container_usable_child_count],
                      ["needs CRS", containerManifest?.action_required_count ?? meta.container_action_required_child_count],
                      ["failed", containerManifest?.failed_child_count ?? meta.container_failed_child_count],
                      ["metadata only", containerManifest?.metadata_only_count ?? meta.container_metadata_only_count],
                      ["advanced metadata", containerManifest?.advanced_metadata_count ?? meta.container_advanced_metadata_count],
                      ["feature dataset groups", containerGroups.length],
                    ]}
                  />
                </section>

                {(Object.keys(containerRuntimeCapabilities).length > 0 || Object.keys(containerRebuildSupport).length > 0) && (
                  <section>
                    <h4 className="text-[10px] font-bold text-cyan-700 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <span className="w-1 h-1 rounded-full bg-cyan-700" />
                      Runtime And Rebuild
                    </h4>
                    <MetadataRows
                      entries={[
                        ["driver", containerRuntimeCapabilities.driver],
                        ["vector read", containerRuntimeCapabilities.vector_read],
                        ["vector write", containerRuntimeCapabilities.vector_write],
                        ["raster read", containerRuntimeCapabilities.raster_read],
                        ["raster write", containerRuntimeCapabilities.raster_write],
                        ["rebuild mode", containerRebuildSupport.mode],
                        ["supported child kinds", containerRebuildSupport.supported_child_kinds],
                        ["unsupported child kinds", containerRebuildSupport.unsupported_child_kinds],
                        ["preserves rasters", containerRebuildSupport.preserves_raster_datasets],
                        ["preserves advanced objects", containerRebuildSupport.preserves_advanced_objects],
                      ]}
                    />
                  </section>
                )}

                <RecordListSection
                  title="Feature Dataset Groups"
                  color="text-teal-700"
                  records={containerGroups}
                  fields={["path", "name", "child_count", "type_counts"]}
                />

                <RecordListSection
                  title="Domains"
                  color="text-indigo-600"
                  records={containerDomains}
                  fields={["type", "description", "field_type", "coded_values"]}
                />

                <RecordListSection
                  title="Subtypes"
                  color="text-purple-600"
                  records={containerSubtypes}
                  fields={["source_layer_name", "field_name", "default_code", "subtypes", "subtype_field", "subtype_code", "description", "domains"]}
                />

                <RecordListSection
                  title="Relationship Classes"
                  color="text-sky-700"
                  records={containerRelationships}
                  fields={["origin_name", "destination_name", "relationship_type", "cardinality"]}
                />

                <RecordListSection
                  title="Attachments"
                  color="text-amber-700"
                  records={containerAttachments}
                  fields={["feature_class_name", "attachment_table_name", "attachment_count", "relationship_name"]}
                />

                <RecordListSection
                  title="Spatial References"
                  color="text-emerald-700"
                  records={containerSpatialRefs}
                  fields={["name", "srs_id", "auth_name", "auth_srid"]}
                />

                <RecordListSection
                  title="Raster And Mosaic Support"
                  color="text-orange-700"
                  records={containerRasterSupport}
                  fields={["name", "processing_status", "processing_error_code", "driver", "can_map", "readable_by_runtime"]}
                />

                <RecordListSection
                  title="Internal System Tables"
                  color="text-slate-500"
                  records={containerSystemTables}
                  fields={["source_layer_name", "gdb_item_type", "processing_status", "processing_error_code"]}
                />
              </>
            )}

            {attachmentFiles.length > 0 && (
              <RecordListSection
                title="Attachment Files"
                color="text-amber-700"
                records={attachmentFiles}
                fields={["filename", "size_bytes", "content_type", "relationship_value", "attachment_id"]}
              />
            )}

            {/* Section: CRS */}
            {crsCode && (
              <section>
                <h4 className="text-[10px] font-bold text-sky-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-sky-600" />
                  CRS
                </h4>
                <div className="space-y-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                  <div className="flex justify-between items-start gap-4">
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">Code</span>
                    <span className="text-[11px] font-mono text-slate-800 break-all text-right">{crsCode}</span>
                  </div>
                  {crsName && crsName !== crsCode && (
                    <div className="flex justify-between items-start gap-4">
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">Name</span>
                      <span className="text-[11px] font-mono text-slate-800 break-all text-right">{crsName}</span>
                    </div>
                  )}
                  {crsType && (
                    <div className="flex justify-between items-start gap-4">
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">Type</span>
                      <span className="text-[11px] font-mono text-slate-800 capitalize">{crsType}</span>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Section: Extent */}
            {(boundsWgs84 || boundsNative) && (
              <section>
                <h4 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-emerald-600" />
                  Extent
                </h4>
                <div className="space-y-2">
                  {boundsWgs84 && (
                    <>
                      <p className="text-[9px] text-slate-400 uppercase font-bold px-1">WGS84 (°)</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">W</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsWgs84[0].toFixed(4)}°</span>
                        </div>
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">E</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsWgs84[2].toFixed(4)}°</span>
                        </div>
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">S</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsWgs84[1].toFixed(4)}°</span>
                        </div>
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">N</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsWgs84[3].toFixed(4)}°</span>
                        </div>
                      </div>
                    </>
                  )}
                  {boundsNative && crsCode && crsCode !== "EPSG:4326" && (
                    <>
                      <p className="text-[9px] text-slate-400 uppercase font-bold px-1 mt-2">Native ({crsCode}{crsUnit ? `, ${crsUnit}` : ""})</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">Xmin</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsNative[0].toFixed(1)}</span>
                        </div>
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">Xmax</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsNative[2].toFixed(1)}</span>
                        </div>
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">Ymin</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsNative[1].toFixed(1)}</span>
                        </div>
                        <div className="bg-slate-50/50 p-2 rounded-lg border border-slate-100">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-1">Ymax</span>
                          <span className="text-[10px] font-mono text-slate-800">{boundsNative[3].toFixed(1)}</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </section>
            )}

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
                        <th className="px-3 py-2 font-bold text-slate-500">Data Type</th>
                        <th className="px-3 py-2 font-bold text-slate-500">Domain</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {fields.map((f, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-3 py-2 text-slate-700 font-mono">{typeof f === 'string' ? f : f.name}</td>
                          <td className="px-3 py-2">
                            <span className="text-[9px] font-bold text-slate-400 uppercase">
                              {getFriendlySchemaTypeLabel(typeof f === "string" ? "unknown" : f.type)}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {typeof f !== "string" && f.domain ? (
                              <div className="space-y-1">
                                <div className="font-semibold text-slate-700">{f.domain.name || "Domain"}</div>
                                {Array.isArray(f.domain.values) && f.domain.values.length > 0 && (
                                  <div className="text-[10px] text-slate-500">
                                    {f.domain.values.slice(0, 4).map((v: any) => `${v.code}: ${v.name}`).join(", ")}
                                    {f.domain.values.length > 4 ? ` +${f.domain.values.length - 4}` : ""}
                                  </div>
                                )}
                                {f.domain.type === "range" && (
                                  <div className="text-[10px] text-slate-500">
                                    {String(f.domain.min ?? "—")} - {String(f.domain.max ?? "—")}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
