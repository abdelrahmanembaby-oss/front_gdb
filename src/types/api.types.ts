/**
 * API and backend-related types
 */

export interface LLMModel {
  value: string;
  display: string;
  provider: string;
  isLocal?: boolean;
  disabled?: boolean;
}

export type Token = {
  access_token: string;
  token_type: string;
  expires_at?: string;
};

export interface PythonCode {
  id: string;
  code: string;
  description: string | null;
  type: "tool" | "workflow";
  created_at: string | null;
  updated_at: string | null;
}

export interface PaginatedPythonCodeResponse {
  items: PythonCode[];
  total: number;
  page: number;
  page_size: number;
}

export interface Tool {
  id: string;
  name: string;
  display_name: string;
  type: "tool" | "workflow";
  created_at: string | null;
  updated_at: string | null;
}

export interface PaginatedToolResponse {
  items: Tool[];
  total: number;
  page: number;
  page_size: number;
}

export interface DevUser {
  id: number;
  email: string;
  first_name: string;
  last_name?: string | null;
  created_at?: string | null;
}

export interface PaginatedDevUserResponse {
  items: DevUser[];
  total: number;
  page: number;
  page_size: number;
}

export interface LLMUsageMonthlyReportItem {
  user_id?: number | null;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  total_tokens: number;
  total_cost_usd: number;
  by_model: Record<string, number>;
  by_session?: Record<string, number>;
}

export interface LLMUsageMonthlyReportResponse {
  items: LLMUsageMonthlyReportItem[];
  year: number;
  month: number;
}

export type TaskDetails = {
  task_id: number;
  name: string;
  description: string;
  status: string;
  result?: Record<string, unknown> | string | null;
  session_id: string;
  message?: string;
  details?: Record<string, unknown> | string | null;
  external_id?: string | null;
  executor?: string | null;
  progress_message?: string | null;
  progress_percent?: number | null;
  toolcall_id?: string;
};

export interface ToolGenerationRequest {
  user_prompt: string;
  thread_id?: string | null;
  temperature?: number;
}

export interface ToolGenerationResponse {
  assistant_response: string;
  thread_id: string;
  model_used: string;
}
