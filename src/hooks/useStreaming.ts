import { addToast } from "@heroui/react";
import { useState } from "react";
import api from "../axios/Axios";
import type { Message } from "../types/Message";
import type { ToolCall } from "../types/ToolCall";

interface BaseStreamingEvent {
  event: string;
  id?: string;
  run_id?: string;
  name?: string;
  metadata?: { langgraph_node?: string;[key: string]: any };
}
interface ChatStreamEvent extends BaseStreamingEvent {
  event: "on_chat_model_stream";
  data: { chunk: { content: string; type: string;[key: string]: any } };
}
interface ToolStartEvent extends BaseStreamingEvent {
  event: "on_tool_start";
  input: any;
  data?: any;
}
interface ToolEndEvent extends BaseStreamingEvent {
  event: "on_tool_end";
  data: { output: string; input: any };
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
      if (!response.ok)
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("No readable stream available");

      const decoder = new TextDecoder();
      let buffer = "";

      let currentAIMessageId: string | null = null;
      const toolMessageMap = new Map<string, string>();
      const runningToolsPerMessage = new Map<string, Set<string>>();
      let hasToolsCompleted = false; // Track if tools have completed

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
      currentAIMessageId = initialMessageId;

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
              addToast({ title: "Streaming Error", color: "danger" });
              setIsStreaming(false);
              return;
            }

            if (event.event === "on_tool_start") {
              if (!event.run_id || !currentAIMessageId) continue;

              toolMessageMap.set(event.run_id, currentAIMessageId);

              if (!runningToolsPerMessage.has(currentAIMessageId)) {
                runningToolsPerMessage.set(currentAIMessageId, new Set());
              }
              runningToolsPerMessage.get(currentAIMessageId)!.add(event.run_id);

              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentAIMessageId
                    ? { ...msg, isAnalyzing: true }
                    : msg
                )
              );

              const toolCall: ToolCall = {
                id: event.run_id,
                name: event.name!,
                args: event.data?.input || event.input,
              };

              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentAIMessageId
                    ? {
                      ...msg,
                      tool_calls: [...(msg.tool_calls || []), toolCall],
                    }
                    : msg
                )
              );

              continue;
            }

            if (event.event === "on_tool_end") {
              if (!event.run_id) continue;
              const parentMsgId = toolMessageMap.get(event.run_id);
              if (!parentMsgId) continue;

              const toolMessage: Message = {
                id: crypto.randomUUID(),
                type: "tool",
                content: JSON.stringify(event.data.output),
                tool_call_id: event.run_id,
                name: event.name,
                additional_kwargs: { created_at: new Date().toISOString() },
              };
              setMessages((prev) => [...prev, toolMessage]);

              const runningTools = runningToolsPerMessage.get(parentMsgId);
              if (runningTools) {
                runningTools.delete(event.run_id);

                if (runningTools.size === 0) {
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === parentMsgId
                        ? { ...msg, isAnalyzing: false }
                        : msg
                    )
                  );
                  runningToolsPerMessage.delete(parentMsgId);
                  hasToolsCompleted = true;
                }
              }

              toolMessageMap.delete(event.run_id);
              continue;
            }

            if (event.event === "on_chat_model_stream") {
              const content = event.data?.chunk?.content || "";
              if (!content) continue;

              // If tools have completed, create a new AI message for the final response
              if (hasToolsCompleted) {
                const newAIMessageId = crypto.randomUUID();
                setMessages((prev) => [
                  ...prev,
                  {
                    id: newAIMessageId,
                    type: "ai",
                    content: content,
                    isStreaming: true,
                    isAnalyzing: false,
                    tool_calls: [],
                    additional_kwargs: { created_at: new Date().toISOString() },
                  },
                ]);
                currentAIMessageId = newAIMessageId;
                hasToolsCompleted = false; // Reset the flag
              } else if (currentAIMessageId) {
                // Regular streaming to existing message
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === currentAIMessageId
                      ? {
                        ...msg,
                        content: msg.content + content,
                        isStreaming: true,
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
