import type { Message } from "./Message";

export interface BaseStreamingEvent {
  event: string;
  id?: string;
  run_id?: string;
  name?: string;
  metadata?: {
    langgraph_node?: string;
    [key: string]: any;
  };
}

export interface ChatStreamEvent extends BaseStreamingEvent {
  event: "on_chat_model_stream";
  data: {
    chunk: {
      content: string;
      type: string;
      tool_call_chunks?: Array<{
        name?: string;
        args?: string;
        id?: string;
        index?: number;
        type?: string;
      }>;
      [key: string]: any;
    };
  };
}

export interface ToolStartEvent extends BaseStreamingEvent {
  event: "on_tool_start";
  input: any;
  data?: any;
}

export interface ToolEndEvent extends BaseStreamingEvent {
  event: "on_tool_end";
  data: {
    output: string;
    input: any;
  };
}

export interface EndEvent extends BaseStreamingEvent {
  event: "end";
}

export interface ErrorEvent extends BaseStreamingEvent {
  event: "on_error";
  data: Record<string, any>;
}

export interface GenericEvent extends BaseStreamingEvent {
  event: "on_custom_event";
  data: Record<string, any>;
}

export type StreamEvent =
  | ChatStreamEvent
  | ToolStartEvent
  | ToolEndEvent
  | EndEvent
  | ErrorEvent
  | GenericEvent;

export interface UseStreamingProps {
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  onComplete?: () => void;
}

export type UseStreamingReturn = {
  streamResponse: (
    sessionId: string,
    query: string,
    existingPlaceholderId?: string
  ) => Promise<void>;
  isStreaming: boolean;
  cancelStream: () => void;
};
