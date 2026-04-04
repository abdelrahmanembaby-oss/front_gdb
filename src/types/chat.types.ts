/**
 * Chat and message-related types
 */

export type SubagentState = {
  active: boolean;
  step: string;
  searchQuery?: string;
};

export type ToolCall = {
  name: string;
  args: Record<string, any>;
  id: string;
  subagentState?: SubagentState;
};

export type MessagePhase =
  | "thinking"
  | "reasoning"
  | "tool_running"
  | "streaming"
  | "done"
  | "error";

export type Message = {
  id: string;
  type: "human" | "ai" | "tool";
  content: string | Array<{ type: string; text: string }>;
  phase?: MessagePhase;
  reasoning?: string | null;
  selected_model?: string | null;
  routing_category?: string | null;
  routing_reasoning?: string | null;
  additional_kwargs?: Record<string, any>;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
  isStreaming?: boolean;
  isAnalyzing?: boolean;
};

export type SSEMessage = {
  type: string;
  data: Record<string, any>;
};

export type TaskStep = {
  step_id: string;
  step_name: string;
  status: "pending" | "progress" | "success" | "failure";
  message: string;
};

export type ChatRequest = {
  query: string;
  provider?: "openai" | "google_genai";
};
