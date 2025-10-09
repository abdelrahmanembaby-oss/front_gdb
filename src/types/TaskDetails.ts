export type TaskDetails = {
  name: string;
  task_id: string;
  description: string;
  session_id: string;
  status: string;
  result?: Record<string, unknown> | string | null;
  meta?: Record<string, unknown> | null;
};
