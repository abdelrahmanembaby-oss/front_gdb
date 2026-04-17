/**
 * API and backend-related types
 */

export interface LLMModel {
  value: string;
  display: string;
  isLocal?: boolean;
  disabled?: boolean;
  internalOnly?: boolean;
  isDefault?: boolean;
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
  description?: string;
  code?: string;
  function_name?: string;
  is_background?: boolean;
  is_active?: boolean;
  visibility?: "user" | "system";
  source?: "codebase" | "database";
  status?: "pending" | "approved" | "rejected";
  created_at: string | null;
  updated_at: string | null;
}

export interface ToolCreateRequest {
  name: string;
  display_name: string;
  type: "tool" | "workflow";
  description?: string;
  code?: string;
  function_name?: string;
  is_background?: boolean;
  is_active?: boolean;
  visibility?: "user" | "system";
  status?: "pending" | "approved" | "rejected";
}

export interface PaginatedToolResponse {
  items: Tool[];
  total: number;
  page: number;
  page_size: number;
}

export interface DevUser {
  id: string; // Changed from number to string (UUIDv7)
  email: string;
  first_name: string;
  last_name?: string | null;
  is_active: boolean;
  created_at?: string | null;
  last_active_at?: string | null;
  roles: string[];
}

export interface UserCreateRequest {
  email: string;
  password?: string;
  first_name: string;
  last_name?: string | null;
  roles: string[];
}

export interface UserUpdateRequest {
  email?: string;
  first_name?: string;
  last_name?: string | null;
  is_active?: boolean;
}

export interface UserResetPasswordRequest {
  password: string;
}

export interface Role {
  id: number; // Internal ID remains number
  name: string;
}

export interface RoleCreateRequest {
  name: string;
}

export interface UserAuthSession {
  id: string;
  details: {
    ip?: string;
    user_agent?: string;
    device_name?: string;
    location?: {
      city?: string;
      region?: string;
      country?: string;
    };
  };
  is_revoked: boolean;
  created_at: string;
  last_active_at: string;
  expires_at: string;
}

export interface PaginatedDevUserResponse {
  items: DevUser[];
  total: number;
  page: number;
  page_size: number;
}

export interface LLMUsageDaySummary {
  total_cost_usd: number;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  total_tokens: number;
  by_model: Record<string, number>;
}

export interface LLMUsageSessionSummary {
  total_cost_usd: number;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  total_tokens: number;
  prompt_count: number;
}

export interface LLMUsagePromptItem {
  observation_id?: string | null;
  started_at?: string | null;
  session_id?: string | null;
  model: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cost_usd: number;
  prompt?: string | null;
  prompt_truncated?: boolean;
}

export interface LLMUsageRangeReportRequest {
  start_date: string;
  end_date: string;
  user_id?: string | null; // Changed from number to string
  users?: string[]; // Changed from number[] to string[]
  models?: string[];
  providers?: string[];
  prompt_page?: number;
  include_prompts?: boolean;
  top_level_only?: boolean;
}

export interface LLMUsageRangeReportItem {
  user_id?: string | null; // Changed from number to string
  user_email?: string | null;
  user_name?: string | null;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  total_tokens: number;
  total_cost_usd: number;
  by_model: Record<string, number>;
  by_tool: Record<string, number>;
  by_day: Record<string, LLMUsageDaySummary>;
  by_session: Record<string, LLMUsageSessionSummary>;
  prompts: LLMUsagePromptItem[];
  prompt_total: number;
  prompt_page: number;
}

export interface LLMUsageRangeReportResponse {
  items: LLMUsageRangeReportItem[];
  start_date: string;
  end_date: string;
}

export interface LLMUsageSessionListItem {
  session_id: string;
  session_name?: string | null;
  session_exists?: boolean;
  prompt_count: number;
  total_cost_usd: number;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  total_tokens: number;
  last_activity_at?: string | null;
}

export interface LLMUsageSessionListResponse {
  items: LLMUsageSessionListItem[];
  total: number;
  page: number;
  page_size: number;
  start_date: string;
  end_date: string;
}

export interface LLMUsageSessionPromptItem {
  prompt: string;
  prompt_truncated?: boolean;
  prompt_created_at?: string | null;
  total_cost_usd: number;
  input_tokens: number;
  output_tokens: number;
  cached_tokens: number;
  total_tokens: number;
  by_model: Record<string, number>;
}

export interface LLMUsageSessionPromptsResponse {
  items: LLMUsageSessionPromptItem[];
  total: number;
  page: number;
  page_size: number;
  session_id: string;
  start_date: string;
  end_date: string;
}

export type TaskDetails = {
  task_id: string; // UUIDv7
  name: string;
  display_name?: string | null;
  description: string;
  status: string;
  failure_code?: string | null;
  result?: Record<string, unknown> | string | null;
  session_id: string;
  message?: string;
  details?: Record<string, unknown> | string | null;
  external_id?: string | null;
  executor?: string | null;
  progress_message?: string | null;
  progress_percent?: number | null;
  estimated_minutes?: number | null;
  estimated_label?: string | null;
  total_steps?: number | null;
  completed_steps?: number | null;
  inline_steps?: Array<{
    step_id: string;
    step_name: string;
    status: "pending" | "progress" | "success" | "failure";
    message: string;
    percent?: number | null;
    order: number;
  }>;
  toolcall_id?: string;
  parent_id?: string | null;
  tool_type?: 'tool' | 'workflow';
  trace_id?: string | null;

  // Resource & Cost tracking (Keep as top-level for billing/summaries)
  billable_duration_seconds?: number | null;
  estimated_cost?: number | null;
  
  // Performance Metrics (Consolidated stats)
  performance_metrics?: {
    cpu_min?: number;
    cpu_max?: number;
    cpu_avg?: number;
    mem_min_mib?: number;
    mem_max_mib?: number;
    mem_avg_mib?: number;
    bytes_processed?: number;
    files_processed?: number;
  } | null;
};

export interface ToolGenerationRequest {
  user_prompt: string;
  thread_id?: string | null;
  temperature?: number;
}

export interface ToolGenerationResult {
  name: string;
  display_name: string;
  description: string;
  type: "tool" | "workflow";
  is_background: boolean;
  code?: string;
  function_name: string;
  visibility?: string;
  message?: string;
  is_active: boolean;
}

export interface ToolGenerationResponse {
  result: ToolGenerationResult;
  thread_id: string;
}

export interface UploadCompleteResponse {
  upload_status: string;
  asset_status: string;
  final_path: string;
  processing_tasks: string[];
  failure_code?: string | null;
  failure_message?: string | null;
  blocking_issues?: Array<Record<string, any>> | null;
}

export interface UploadAssetState {
  asset_id: string;
  asset_name?: string | null;
  status: string;
  metadata?: Record<string, any> | null;
  blocking_issues?: Array<Record<string, any>> | null;
  created_by_task_id?: string | null;
}

export interface UploadAssetStateResponse {
  assets: UploadAssetState[];
}

export interface AssignCrsRequest {
  asset_id: string;
  crs: string;
}

export interface AssignCrsResponse {
  asset_id: string;
  status: string;
  metadata?: Record<string, any> | null;
  blocking_issues?: Array<Record<string, any>> | null;
}

export interface CrsOption {
  authority: string;
  code: string;
  crs: string;
  name: string;
  type?: string | null;
  area_of_use?: string | null;
}

export interface CrsSearchResponse {
  items: CrsOption[];
}

export interface MapConfig {
  id: string;
  session_id: string;
  dataset: string;
  name: string;
  description?: string | null;
  config: Record<string, any>;
  created_at?: string;
  filename?: string; // Legacy/Compat
}

export interface MapConfigResponse {
  maps: MapConfig[];
}

export interface Job {
  id: number; // Internal template remains number
  name: string;
  executor: string;
  identifier: string;
  cpu: number;
  memory_mib: number;
  cpu_price_per_sec: number;
  memory_price_per_sec: number;
  ssd_price_per_gb_sec: number;
  base_fee: number;
  ssd_count: number;
  task_count?: number;
  config: Record<string, any>;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface JobCreateRequest {
  name: string;
  executor: string;
  identifier: string;
  cpu: number;
  memory_mib: number;
  cpu_price_per_sec: number;
  memory_price_per_sec: number;
  ssd_price_per_gb_sec: number;
  base_fee: number;
  ssd_count: number;
  config: Record<string, any>;
  is_active: boolean;
}

export interface JobUpdateRequest {
  name?: string;
  executor?: string;
  identifier?: string;
  cpu?: number;
  memory_mib?: number;
  cpu_price_per_sec?: number;
  memory_price_per_sec?: number;
  ssd_price_per_gb_sec?: number;
  base_fee?: number;
  ssd_count?: number;
  config?: Record<string, any>;
  is_active?: boolean;
}

export interface JobPerformanceReportRequest {
  start_date: string;
  end_date: string;
  job_id?: number | null;
  status?: string | null;
  search?: string;
  page?: number;
  page_size?: number;
  parent_id?: string;
}

export interface JobPerformanceReportItem {
  task_id: string;
  parent_id?: string | null;
  external_id: string;
  executor: string;
  tool_name: string;
  intent?: string | null;
  tool_description?: string | null;
  status: string;
  failure_code?: string | null;
  duration_seconds: number;
  
  // User Context
  user?: {
    id: string;
    full_name: string;
    email: string;
  } | null;

  // Hierarchical
  child_count: number;
  total_tree_cost: number;

  // Escalation tracking
  escalated_from_id?: string | null;
  retry_count: number;
  trace_id?: string | null;

  // Allocation
  tier_name: string;
  allocated_cpu: number;
  allocated_mem_mib: number;
  
  // Utilization & Efficiency (%) - derived from metrics
  cpu_efficiency?: number | null;
  mem_efficiency?: number | null;

  // Consolidated Metrics
  performance_metrics?: {
    cpu_min?: number;
    cpu_max?: number;
    cpu_avg?: number;
    mem_min_mib?: number;
    mem_max_mib?: number;
    mem_avg_mib?: number;
    bytes_processed?: number;
    files_processed?: number;
  } | null;

  task_input?: {
    name: string;
    args: Record<string, any>;
  } | null;

  task_message?: string | null;
  task_result?: Record<string, any> | string | null;

  // Data Footprint (Legacy compat / derived)
  bytes_processed?: number | null;
  file_count?: number | null;
  io_metrics?: {
    inputs: { id?: string; name: string; size_bytes: number }[];
    outputs: { id?: string; name: string; size_bytes: number; file_format?: string; purpose?: string }[];
    total_bytes: number;
    file_count: number;
  } | null;
  
  estimated_cost?: number | null;
  error_message?: string | null;
  error_details?: {
    error?: string | null;
    error_type?: string | null;
    failure_code?: string | null;
    phase?: string | null;
    traceback?: string | null;
    stderr_tail?: string | null;
    stdout_tail?: string | null;
    subprocess_cmd?: string[] | null;
    exit_code?: number | null;
    signal?: number | null;
    oom_suspected?: boolean | null;
    diagnostic_tags?: string[] | null;
  } | null;
  created_at: string;
}

export interface PaginatedJobPerformanceResponse {
  items: JobPerformanceReportItem[];
  total: number;
  page: number;
  page_size: number;
}

// ------------------------------------------------------------------
// Dependency Registry Types
// ------------------------------------------------------------------

export interface DependencyLinks {
  github?: string;
  homepage?: string;
  [key: string]: string | undefined;
}

export interface Dependency {
  id: number;
  name: string;
  category: "package" | "api" | "system" | "static";
  status: "native" | "pending" | "approved" | "rejected";
  license?: string | null;
  citation?: string | null;
  rejection_reason?: string | null;
  usage_count: number;
  first_seen_at: string;
  last_reported_at: string;
  version_hint?: string | null;
  links?: DependencyLinks | null;
}

export interface DependencyUpdateRequest {
  category?: string;
  status?: string;
  license?: string;
  citation?: string;
  rejection_reason?: string;
  links?: DependencyLinks | null;
}

export interface DependencyCreateRequest {
  name: string;
  category: "package" | "api" | "system" | "static";
  status: "native" | "pending" | "approved" | "rejected";
  license?: string;
  citation?: string;
  rejection_reason?: string;
  version_hint?: string;
  links?: DependencyLinks | null;
}

export interface PaginatedDependencyResponse {
  items: Dependency[];
  total: number;
  page: number;
  page_size: number;
}

export interface DependencyUsageLog {
  id: number;
  dependency_id: number;
  dependency_name_snapshot: string;
  action: string;
  purpose?: string | null;
  prompt_excerpt?: string | null;
  version_hint?: string | null;
  blocked_reason?: string | null;
  user_id?: string | null;
  session_id?: string | null;
  created_at: string;
}

export interface PaginatedDependencyUsageLogResponse {
  items: DependencyUsageLog[];
  total: number;
  page: number;
  page_size: number;
}

export type DevUserListItem = {
  id: string; // UUID comes as string in JSON
  email: string;
  first_name: string;
  last_name?: string | null;
  is_active: boolean;
  created_at?: string | null;
  last_login_at?: string | null;
  roles: string[];
};
