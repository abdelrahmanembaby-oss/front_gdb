import { addToast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import api from "../axios/Axios";
import type { Message, ToolCall } from "../types/Message";
import { genericStreamErrorMessage } from "../utils/data";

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
  cancelStream: () => void;
}

export const useStreaming = ({
  setMessages,
  onComplete,
}: UseStreamingProps): UseStreamingReturn => {
  const [isStreaming, setIsStreaming] = useState(false);
  const pendingToolCallsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);

  // Cancel any ongoing stream
  const cancelStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setMessages((prev) =>
      prev.map((msg) =>
        msg.isStreaming || msg.isAnalyzing
          ? {
            ...msg,
            isStreaming: false,
            isAnalyzing: false,
            interrupted: true,
          }
          : msg
      )
    );

    setIsStreaming(false);
  }, []);

  useEffect(() => {
    return () => {
      cancelStream(); // auto-abort if component using hook unmounts
    };
  }, [cancelStream]);

  // Batch tool calls to prevent race conditions
  const addToolCall = useCallback(
    (messageId: string, toolCall: ToolCall) => {
      if (pendingToolCallsRef.current.has(toolCall.id)) {
        return;
      }
      pendingToolCallsRef.current.add(toolCall.id);

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === messageId
            ? {
              ...msg,
              tool_calls: [...(msg.tool_calls || []), toolCall],
              isAnalyzing: true,
              isStreaming: false,
            }
            : msg
        )
      );
    },
    [setMessages]
  );

  const streamResponse = async (sessionId: string, query: string) => {
    if (isStreaming) cancelStream();

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();

    try {
      const token = localStorage.getItem("access_token");
      const provider = (
        localStorage.getItem(`llm_model_${sessionId}`) || "openai"
      ).split("/")[0];
      let currentMessageId: string | null = null;

      const initialMessageId = crypto.randomUUID();

      // Initial thinking message
      setMessages((prev) => [
        ...prev,
        {
          id: initialMessageId,
          type: "ai",
          content: "",
          isStreaming: true,
          isAnalyzing: false,
          additional_kwargs: { created_at: new Date().toISOString() },
        },
      ]);

      currentMessageId = initialMessageId;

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
          signal: abortControllerRef.current.signal,
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No readable stream available");

      const decoder = new TextDecoder();
      let buffer = "";
      let isToolPhase = false;
      let expectedToolCount = 0;
      let completedToolCount = 0;

      pendingToolCallsRef.current.clear(); // Reset for new conversation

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
              break;
            }

            if (event.event === "on_error") {
              setMessages((prev) =>
                prev.map((msg) => {
                  if (msg.id === currentMessageId && msg.content === "") {
                    return {
                      ...msg,
                      content: `${event.data.message}`,
                      isStreaming: false,
                      isAnalyzing: false,
                      additional_kwargs: {
                        isError: true,
                      },
                    };
                  } else if (msg.type === "ai") {
                    return { ...msg, isStreaming: false, isAnalyzing: false };
                  }
                  return msg;
                })
              );

              addToast({
                title: "Streaming Error",
                color: "danger",
              });

              setIsStreaming(false);
              break;
            }

            // Tool start
            if (event.event === "on_tool_start") {
              isToolPhase = true;
              if (
                event.name &&
                event.data.input &&
                event.run_id &&
                currentMessageId
              ) {
                const toolCallId =
                  event.data.input.tool_call_id || event.run_id;
                const toolCall: ToolCall = {
                  id: toolCallId,
                  name: event.name,
                  args: event.data.input,
                };

                // Use the batched function to add tool call
                addToolCall(currentMessageId, toolCall);
              } else {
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
              completedToolCount++;

              const toolCallId = event.data.input.tool_call_id || event.run_id;

              // Tool response message
              if (event.run_id && event.data?.output && event.name) {
                const toolMessage: Message = {
                  id: crypto.randomUUID(),
                  type: "tool",
                  content: JSON.stringify(event.data.output),
                  tool_call_id: toolCallId,
                  name: event.name,
                  additional_kwargs: { created_at: new Date().toISOString() },
                };
                setMessages((prev) => [...prev, toolMessage]);
              }

              // Stop analyzing on the message that has this specific tool call
              setMessages((prev) =>
                prev.map((msg) => {
                  if (msg.tool_calls?.some((tc) => tc.id === toolCallId)) {
                    return { ...msg, isAnalyzing: false };
                  }
                  return msg;
                })
              );

              // If all tools are complete, reset for final response
              if (
                completedToolCount >= expectedToolCount &&
                expectedToolCount > 0
              ) {
                currentMessageId = null;
                completedToolCount = 0;
                expectedToolCount = 0;
                pendingToolCallsRef.current.clear(); // Clear for next batch

                // Initial thinking message
                const newAiMessageId = crypto.randomUUID();
                setMessages((prev) => [
                  ...prev,
                  {
                    id: newAiMessageId,
                    type: "ai",
                    content: "",
                    isStreaming: true,
                    isAnalyzing: false,
                    tool_calls: [],
                    additional_kwargs: { created_at: new Date().toISOString() },
                  },
                ]);
                currentMessageId = newAiMessageId;
              }

              continue;
            }

            // Chat model stream content
            if (event.event === "on_chat_model_stream") {
              const content = event.data?.chunk?.content || "";

              // Always track tool call chunks to determine expected tool count (comes before on_tool_start)
              const toolCallChunks = event.data?.chunk?.tool_call_chunks || [];

              for (const chunk of toolCallChunks) {
                if (typeof chunk.index === "number") {
                  expectedToolCount = Math.max(
                    expectedToolCount,
                    chunk.index + 1
                  );
                } else if (chunk.id) expectedToolCount++;
              }

              if (!isToolPhase && currentMessageId) {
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
      if ((error as any).name === "AbortError") {
        console.log("Stream aborted");
      } else {
        console.error("Streaming error:", error);
        setMessages((prev) => {
          // First stop any AI messages that were still streaming/analyzing
          const cleaned = prev.map((msg) =>
            msg.type === "ai" && (msg.isStreaming || msg.isAnalyzing)
              ? { ...msg, isStreaming: false, isAnalyzing: false }
              : msg
          );

          // Then append the error message
          return [
            ...cleaned,
            {
              id: crypto.randomUUID(),
              content: genericStreamErrorMessage,
              type: "ai",
              isStreaming: false,
              isAnalyzing: false,
              additional_kwargs: {
                created_at: new Date().toISOString(),
                isError: true,
              },
            },
          ];
        });

        addToast({
          title: "Streaming Error",
          color: "danger",
        });
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  return { streamResponse, isStreaming, cancelStream };
};
