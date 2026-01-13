export const SSEEventType = {
  TASK_STATE: "TASK_STATE",
  AGENT_TASK_COMPLETED: "AGENT_TASK_COMPLETED",
  STREAM_ABORTED: "STREAM_ABORTED",
  CONNECTED: "CONNECTED",
} as const;

export type SSEEventType = (typeof SSEEventType)[keyof typeof SSEEventType];
