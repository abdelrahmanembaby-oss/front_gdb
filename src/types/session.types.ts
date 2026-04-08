/**
 * Session-related types
 */

export type SessionInfo = {
  session_id: string;
  name: string;
};

export type BlockingIssue = {
  code: string;
  message: string;
  [key: string]: any;
};

export type SessionFile = {
  name: string;
  display_name?: string;
  asset_id: string;
  kind: string;
  size: string;
  last_modified?: string;
  created_at?: string;
  file_format?: string;
  status?: string;
  blocking_issues?: BlockingIssue[];
  metadata?: Record<string, any>;
  can_map?: boolean;
  asset_role?: string;
  root_asset_id?: string;
  parent_asset_id?: string;
  container_asset_id?: string;
};
