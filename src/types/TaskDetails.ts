export type TaskDetails = {
  task_id: string;
  name: string;
  description: string;
  status: string;
  result?: Record<string, unknown> | string | null;
  session_id: string;
  message?: string;
  details?: Record<string, unknown> | string | null;
  toolcall_id?: string;
};
