import type { Message } from "./chat.types";

/**
 * Base event interface for all streaming events.
 */
export interface BaseStreamingEvent {
  event: string;
}

/**
 * Chat model streaming chunks (LLM token-level output).
 */
export interface ChatStreamEvent extends BaseStreamingEvent {
  event: "on_chat_model_stream";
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
  event: "on_tool_start";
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
  event: "on_tool_end";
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
  event: "on_analyst_meta";
  data: {
    additional_kwargs: { [key: string]: any };
  };
}

/**
 * Custom or system message event (like task queued, small talk, etc.).
 */
export interface GenericEvent extends BaseStreamingEvent {
  event: "on_custom_event";
  data: {
    type: string;
    message: string;
    additional_kwargs?: { [key: string]: any };
  };
}

/**
 * Streaming ended.
 */
export interface EndEvent extends BaseStreamingEvent {
  event: "end";
  data?: undefined;
}

/**
 * Error during streaming.
 */
export interface ErrorEvent extends BaseStreamingEvent {
  event: "on_error";
  data: {
    message: string;
    code?: string;
    [key: string]: any;
  };
}

/**
 * Unified event type.
 */
export type StreamEvent =
  | ChatStreamEvent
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
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  onComplete?: () => void;
}

/**
 * Return type for the useStreaming hook.
 */
export type UseStreamingReturn = {
  streamResponse: (
    query: string,
    existingPlaceholderId?: string
  ) => Promise<void>;
  isStreaming: boolean;
  cancelStream: () => void;
};
