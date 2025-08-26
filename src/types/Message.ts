import type { export ToolCall } from "./ToolCall";

export type Message = {
  id: string;
  type: "human" | "ai" | "tool";
  content: string | Array<{ type: string; text: string }>;
  additional_kwargs?: Record<string, any>;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
  isStreaming?: boolean;
  isAnalyzing?: boolean;
  isError?: boolean;
};
