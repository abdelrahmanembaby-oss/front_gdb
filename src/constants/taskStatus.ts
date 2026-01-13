export const TaskStatus = {
  PENDING: "PENDING",
  STARTED: "STARTED",
  PROGRESS: "PROGRESS",
  SUCCESS: "SUCCESS",
  FAILURE: "FAILURE",
  RETRY: "RETRY",
  REVOKED: "REVOKED",
} as const;

export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

export const ACTIVE_TASK_STATUSES = new Set<TaskStatus>([
  TaskStatus.PENDING,
  TaskStatus.STARTED,
  TaskStatus.PROGRESS,
  TaskStatus.RETRY,
]);

export const TERMINAL_TASK_STATUSES = new Set<TaskStatus>([
  TaskStatus.SUCCESS,
  TaskStatus.FAILURE,
  TaskStatus.REVOKED,
]);
