/**
 * Session-related types
 */

export type SessionInfo = {
  session_id: string;
  name: string;
};

export type SessionFile = {
  name: string;
  size: string;
  last_modified?: string;
  created_at?: string;
  is_temp: boolean;
  is_user_uploaded: boolean;
};

