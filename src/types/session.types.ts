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
  role?: string;                 // primary | sidecar | cog | geoparquet | visualization
  status?: string;               // uploading | processing | ready | failed
};
