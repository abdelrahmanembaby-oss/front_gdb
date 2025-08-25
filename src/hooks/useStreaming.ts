import { addToast } from "@heroui/react";
import { useState } from "react";
import api from "../axios/Axios";
import type { Message, ToolCall } from "../types/Message";

interface BaseStreamingEvent {
  event: string;
  id?: string;
  run_id?: string;
  name?: string;
  metadata?: {
    langgraph_node?: string;
    [key: string]: any;
  };
}

interface ChatStreamEvent extends BaseStreamingEvent {
  event: "on_chat_model_stream";
  data: {
    chunk: {
      content: string;
      type: string;
      [key: string]: any;
    };
  };
}

interface ToolStartEvent extends BaseStreamingEvent {
  event: "on_tool_start";
  input: any;
  data?: any;
}

interface ToolEndEvent extends BaseStreamingEvent {
  event: "on_tool_end";
  data: {
    output: string;
    input: any;
  };
}

interface EndEvent extends BaseStreamingEvent {
  event: "end";
}

interface ErrorEvent extends BaseStreamingEvent {
  event: "on_error";
  data: Record<string, any>;
}

type StreamEvent =
  | ChatStreamEvent
  | ToolStartEvent
  | ToolEndEvent
  | EndEvent
  | ErrorEvent;

interface UseStreamingProps {
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  onComplete?: () => void;
}

interface UseStreamingReturn {
  streamResponse: (sessionId: string, query: string) => Promise<void>;
  isStreaming: boolean;
}

export const useStreaming = ({
  setMessages,
  onComplete,
}: UseStreamingProps): UseStreamingReturn => {
  const [isStreaming, setIsStreaming] = useState(false);

  const streamResponse = async (sessionId: string, query: string) => {
    if (isStreaming) return;
    setIsStreaming(true);

    try {
      const token = localStorage.getItem("access_token");
      const provider = (
        localStorage.getItem(`llm_model_${sessionId}`) || "openai"
      ).split("/")[0];

      const response = await fetch(
        `${api.defaults.baseURL}/agent/stream?session_id=${sessionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ query, llm_provider: provider }),
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No readable stream available");

      const decoder = new TextDecoder();
      let buffer = "";
      let currentMessageId: string | null = null;
      let isToolPhase = false;

      // Initial thinking message
      const initialMessageId = crypto.randomUUID();
      setMessages((prev) => [
        ...prev,
        {
          id: initialMessageId,
          type: "ai",
          content: "",
          isStreaming: true,
          isAnalyzing: false,
          tool_calls: [],
          additional_kwargs: { created_at: new Date().toISOString() },
        },
      ]);
      currentMessageId = initialMessageId;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const dataStr = line.slice(6).trim();
          if (!dataStr) continue;

          try {
            const event: StreamEvent = JSON.parse(dataStr);

            // End of stream
            if (event.event === "end") {
              setMessages((prev) =>
                prev.map((msg) => ({
                  ...msg,
                  isStreaming: false,
                  isAnalyzing: false,
                }))
              );
              onComplete?.();
              return;
            }

            if (event.event === "on_error") {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.type === "ai"
                    ? { ...msg, isStreaming: false, isAnalyzing: false }
                    : msg
                )
              );

              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageId && msg.content === ""
                    ? {
                      ...msg,
                      content: `⚠️ Error: ${event.data.message}`,
                      isStreaming: false,
                      isAnalyzing: false,
                      isError: true,
                    }
                    : msg
                )
              );
              addToast({
                title: "Streaming Error",
                color: "danger",
              });

              setIsStreaming(false);
              return;
            }

            // Tool start
            if (event.event === "on_tool_start") {
              isToolPhase = true;

              if (event.name && event.data?.input && event.run_id) {
                const toolCall: ToolCall = {
                  id: event.run_id,
                  name: event.name,
                  args: event.data.input,
                };
                if (currentMessageId) {
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === currentMessageId
                        ? {
                          ...msg,
                          tool_calls: [...(msg.tool_calls || []), toolCall],
                          isAnalyzing: true,
                          isStreaming: false,
                        }
                        : msg
                    )
                  );
                }
              }

              // Ensure current message is analyzing
              if (currentMessageId) {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === currentMessageId
                      ? { ...msg, isAnalyzing: true, isStreaming: false }
                      : msg
                  )
                );
              }
              continue;
            }

            // Tool end
            if (event.event === "on_tool_end") {
              isToolPhase = false;

              // Tool response message
              if (event.run_id && event.data?.output && event.name) {
                const toolMessage: Message = {
                  id: crypto.randomUUID(),
                  type: "tool",
                  content: JSON.stringify(event.data.output),
                  tool_call_id: event.run_id,
                  name: event.name,
                  additional_kwargs: { created_at: new Date().toISOString() },
                };
                setMessages((prev) => [...prev, toolMessage]);
              }

              // Stop analyzing on the message that has this specific tool call
              setMessages((prev) =>
                prev.map((msg) => {
                  if (msg.tool_calls?.some((tc) => tc.id === event.run_id)) {
                    return { ...msg, isAnalyzing: false };
                  }
                  return msg;
                })
              );

              // New AI message for continuation
              const newAIMessageId = crypto.randomUUID();
              setMessages((prev) => [
                ...prev,
                {
                  id: newAIMessageId,
                  type: "ai",
                  content: "",
                  isStreaming: true,
                  isAnalyzing: false,
                  tool_calls: [],
                  additional_kwargs: { created_at: new Date().toISOString() },
                },
              ]);
              currentMessageId = newAIMessageId;

              continue;
            }

            // Chat model stream content
            if (event.event === "on_chat_model_stream") {
              const content = event.data?.chunk?.content || "";
              if (!content || isToolPhase) continue;

              if (currentMessageId) {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === currentMessageId
                      ? {
                        ...msg,
                        content: msg.content + content,
                        isStreaming: true,
                        isAnalyzing: false,
                      }
                      : msg
                  )
                );
              }
            }
          } catch (parseError) {
            console.warn("Failed to parse stream event:", dataStr, parseError);
          }
        }
      }
    } catch (error) {
      console.error("Streaming error:", error);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          content: `❌ Failed: ${error instanceof Error ? error.message : "Unknown error"
            }`,
          type: "ai",
          tool_calls: [],
          additional_kwargs: { created_at: new Date().toISOString() },
        },
      ]);
    } finally {
      setIsStreaming(false);
    }
  };

  return { streamResponse, isStreaming };
};
