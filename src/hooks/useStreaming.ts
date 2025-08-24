import { useState } from "react";
import api from "../api/Axios";
import type { Message } from "../types/Message";

// New backend event types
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

type StreamEvent = ChatStreamEvent | ToolStartEvent | ToolEndEvent | EndEvent;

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
    if (isStreaming) return; // Prevent multiple concurrent streams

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
      if (!reader) {
        throw new Error("No readable stream available");
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let currentMessageId: string | null = null;
      let isToolPhase = false;
      let hasSeenContent = false;
      let hasEverSeenTool = false; // Track if we've ever seen tools in this session

      // Create initial thinking message
      const initialMessageId = crypto.randomUUID();
      setMessages((prev) => [
        ...prev,
        {
          id: initialMessageId,
          content: "",
          type: "ai",
          isStreaming: true,
          additional_kwargs: { created_at: new Date().toISOString() },
        },
      ]);
      currentMessageId = initialMessageId;

      // Process stream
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

            // Handle end of stream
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

            // Handle tool start - switch to analyzing mode
            if (event.event === "on_tool_start") {
              isToolPhase = true;
              hasEverSeenTool = true;

              if (!hasSeenContent && currentMessageId) {
                // Convert thinking to analyzing (first time)
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === currentMessageId
                      ? {
                        ...msg,
                        isAnalyzing: true,
                        isStreaming: false,
                      }
                      : msg
                  )
                );
              } else if (hasSeenContent) {
                // Create new analyzing message only if we had content
                if (currentMessageId) {
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === currentMessageId
                        ? { ...msg, isStreaming: false }
                        : msg
                    )
                  );
                }

                const analyzeMessageId = crypto.randomUUID();
                setMessages((prev) => [
                  ...prev,
                  {
                    id: analyzeMessageId,
                    content: "",
                    type: "ai",
                    isAnalyzing: true,
                    isStreaming: false,
                    additional_kwargs: { created_at: new Date().toISOString() },
                  },
                ]);
                currentMessageId = analyzeMessageId;
              }
              // If we haven't seen content but have seen tools before,
              // just stay in current analyzing state
              continue;
            }

            // Handle tool end - prepare for content streaming
            if (event.event === "on_tool_end") {
              isToolPhase = false;

              // Don't stop analyzing yet - might have more tools coming
              // Just mark that we're ready for content
              if (currentMessageId) {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === currentMessageId
                      ? { ...msg, isAnalyzing: true } // Keep analyzing state
                      : msg
                  )
                );
              }
              continue;
            }

            // Handle chat model stream events
            if (event.event === "on_chat_model_stream") {
              const content = event.data?.chunk?.content || "";

              // Skip if no content or we're in tool phase
              if (!content || isToolPhase) continue;

              hasSeenContent = true;

              // If we've seen tools before and this is real content,
              // transform analyzing message to streaming content
              if (hasEverSeenTool && currentMessageId) {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === currentMessageId
                      ? {
                        ...msg,
                        content: msg.content + content,
                        isStreaming: true,
                        isAnalyzing: false, // Stop analyzing, start streaming
                      }
                      : msg
                  )
                );
              } else if (currentMessageId) {
                // Normal content streaming (no tools seen yet)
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

      // Add error message
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          content: `❌ Failed: ${error instanceof Error ? error.message : "Unknown error"
            }`,
          type: "ai",
          additional_kwargs: { created_at: new Date().toISOString() },
        },
      ]);
    } finally {
      setIsStreaming(false);
    }
  };

  return {
    streamResponse,
    isStreaming,
  };
};
