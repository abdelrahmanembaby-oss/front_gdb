/**
 * Session-related types
 */

export type SessionInfo = {
  session_id: string;
  name: string;
};

export type SessionFile = {
  name: string;
  asset_id: string;              // Primary identifier (UUID)
  kind: string;                  // Logical type: vector | raster | tabular | document
  size: string;
  last_modified?: string;
  created_at?: string;
  is_temp: boolean;
  file_format?: string;          // geoparquet | cog | shapefile | csv | etc.
  status?: string;               // uploading | processing | ready | failed
  metadata?: Record<string, any>;
  // Lineage / logical flags (top-level columns on assets)
  is_logical?: boolean;
  asset_role?: string;
  root_asset_id?: string;
  parent_asset_id?: string;
  container_asset_id?: string;
};
