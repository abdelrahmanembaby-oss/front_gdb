import type { Message } from "./chat.types";

/**
 * Base event interface for all streaming events.
 */
export interface BaseStreamingEvent {
  event_type: string;
  session_id?: string;
}

/**
 * Chat model streaming chunks (LLM token-level output).
 */
export interface ChatStreamEvent extends BaseStreamingEvent {
  event_type: "on_chat_model_stream";
  data: {
    chunk: {
      content: string;
    },
    run_id: string;

  };
}

/**
 * Tool execution started.
 */
export interface ToolStartEvent extends BaseStreamingEvent {
  event_type: "on_tool_start";
  data: {
    id: string;
    name: string;
    input: any;
  };
}

/**
 * Tool execution completed.
 */
export interface ToolEndEvent extends BaseStreamingEvent {
  event_type: "on_tool_end";
  data: {
    name: string;
    tool_call_id: string;
    output: any;
  };
}

/**
 * Analyst (LLM node) metadata event.
 * Carries additional_kwargs from the AIMessage.
 */
export interface AnalystMetaEvent extends BaseStreamingEvent {
  event_type: "on_analyst_meta";
  data: {
    additional_kwargs: { [key: string]: any };
    selected_model?: string | null;
    routing_category?: string | null;
    routing_reasoning?: string | null;
  };
}

/**
 * Custom or system message event (like task queued, small talk, etc.).
 */
export interface GenericEvent extends BaseStreamingEvent {
  event_type: "on_custom_event";
  data: {
    type: string;
    message?: string;
    created_at?: string;
    additional_kwargs?: { [key: string]: any };
  };
}

/**
 * Streaming ended.
 */
export interface EndEvent extends BaseStreamingEvent {
  event_type: "end";
  data?: undefined;
}

/**
 * Error during streaming.
 */
export interface ErrorEvent extends BaseStreamingEvent {
  event_type: "on_error";
  data: {
    message: string;
    code?: string;
    [key: string]: any;
  };
}

/**
 * Reasoning block event (OpenAI o-series, Anthropic thinking).
 * Emitted token-by-token before text chunks for the same run_id.
 */
export interface AgentReasoningEvent extends BaseStreamingEvent {
  event_type: "on_agent_reasoning";
  data: {
    run_id: string;
    chunk: string;
    created_at?: string;
  };
}

/**
 * Unified event type.
 */
export type StreamEvent =
  | ChatStreamEvent
  | AgentReasoningEvent
  | ToolStartEvent
  | ToolEndEvent
  | AnalystMetaEvent
  | GenericEvent
  | EndEvent
  | ErrorEvent;

/**
 * Hook props for managing message streaming.
 */
export interface UseStreamingProps {
  updateSessionMessages: (
    sessionId: string,
    updater: React.SetStateAction<Message[]>
  ) => void;
  getSessionMessages: (sessionId: string) => Message[];
  getCurrentSessionId: () => string | undefined;
  getSessionName?: (sessionId: string) => string | undefined;
  onComplete?: (sessionId: string) => void;
}

/**
 * Return type for the useStreaming hook.
 */
export type UseStreamingReturn = {
  streamResponse: (
    query: string,
    existingPlaceholderId?: string,
    targetSessionId?: string
  ) => Promise<void>;
  isStreaming: boolean;
  isSessionStreaming: (sessionId?: string) => boolean;
  cancelStream: (targetSessionId?: string) => void;
  clearSessionState: (sessionId: string) => void;
};
