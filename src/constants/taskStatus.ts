export enum TaskStatus {
  PENDING = "PENDING",
  PROGRESS = "PROGRESS",
  SUCCESS = "SUCCESS",
  FAILURE = "FAILURE",
  CANCELLED = "CANCELLED",
}

export const ACTIVE_STATUSES = [
  TaskStatus.PENDING,
  TaskStatus.PROGRESS,
];

export const TERMINAL_STATUSES = [
  TaskStatus.SUCCESS,
  TaskStatus.FAILURE,
  TaskStatus.CANCELLED,
];

export const ACTIVE_TASK_STATUSES = new Set([
  TaskStatus.PENDING,
  TaskStatus.PROGRESS,
]);
