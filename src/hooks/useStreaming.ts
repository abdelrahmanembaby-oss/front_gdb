import { addToast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import api from "../axios/Axios";
import type { Message, ToolCall } from "../types/Message";
import type {
  StreamEvent,
  UseStreamingProps,
  UseStreamingReturn,
} from "../types/stream.types";
import { genericStreamErrorMessage } from "../utils/data";
import { useSSE } from "./useSSE"; // Adjust path as needed

export const useStreaming = ({
  setMessages,
  onComplete,
}: UseStreamingProps): UseStreamingReturn => {
  const [isStreaming, setIsStreaming] = useState(false);
  const pendingToolCallsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const currentMessageIdRef = useRef<string | null>(null);

  const { subscribe } = useSSE();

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
    currentMessageIdRef.current = null;
  }, [setMessages]);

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

  // Handle SSE messages
  const handleSSEMessage = useCallback(
    (event: StreamEvent) => {
      if (!isStreaming) return;

      let currentMessageId = currentMessageIdRef.current;

      try {
        switch (event.event) {
          case "end":
            // Stream finished
            setMessages((prev) =>
              prev.map((msg) => ({
                ...msg,
                isStreaming: false,
                isAnalyzing: false,
              }))
            );
            setIsStreaming(false);
            currentMessageIdRef.current = null;
            onComplete?.();
            return;

          case "on_error":
            setMessages((prev) =>
              prev.map((msg) => {
                if (msg.id === currentMessageId && msg.content === "") {
                  return {
                    ...msg,
                    content: `${event.data.message}`,
                    isStreaming: false,
                    isAnalyzing: false,
                    additional_kwargs: { isError: true },
                  };
                } else if (msg.type === "ai") {
                  return { ...msg, isStreaming: false, isAnalyzing: false };
                }
                return msg;
              })
            );

            addToast({ title: "Streaming Error", color: "danger" });
            setIsStreaming(false);
            return;

          case "on_custom_event":
            if (event.name === "agent_response") {
              setMessages((prev) => [
                ...prev,
                {
                  id: crypto.randomUUID(),
                  type: "ai",
                  content: event.data.message,
                  isStreaming: false,
                  isAnalyzing: false,
                  additional_kwargs: {
                    created_at: new Date().toISOString(),
                  },
                },
              ]);
            }

            return;

          case "on_tool_start":
            if (
              event.name &&
              event.data?.input &&
              event.run_id &&
              currentMessageId
            ) {
              const toolCallId = event.data.input.tool_call_id || event.run_id;
              const toolCall: ToolCall = {
                id: toolCallId,
                name: event.name,
                args: event.data.input,
              };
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
            return;

          case "on_tool_end":
            const toolCallId = event.data.input.tool_call_id || event.run_id;

            // Add tool output as a message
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

            // Stop analyzing for messages tied to that tool call
            setMessages((prev) =>
              prev.map((msg) =>
                msg.tool_calls?.some((tc) => tc.id === toolCallId)
                  ? { ...msg, isAnalyzing: false }
                  : msg
              )
            );

            // Always prepare next AI message for the model’s resumed output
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
            currentMessageIdRef.current = newAiMessageId;
            return;

          case "on_chat_model_stream":

            const content = event.data?.chunk?.content || "";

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
            return;
        }
      } catch (error) {
        console.warn("Failed to process stream event:", event, error);
      }
    },
    [isStreaming, addToolCall, setMessages, onComplete]
  );

  // Subscribe to SSE messages
  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  useEffect(() => {
    return () => {
      cancelStream(); // auto-abort if component using hook unmounts
    };
  }, [cancelStream]);

  const streamResponse = async (sessionId: string, query: string) => {
    if (isStreaming) cancelStream();

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();
    pendingToolCallsRef.current.clear();

    try {
      const token = localStorage.getItem("access_token");
      const provider = (
        localStorage.getItem(`llm_model_${sessionId}`) || "openai"
      ).split("/")[0];

      const initialMessageId = crypto.randomUUID();
      currentMessageIdRef.current = initialMessageId;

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

      // Make the API call to start streaming (the SSE will handle the response)
      const response = await fetch(
        `${api.defaults.baseURL}/agent/stream?session_id=${sessionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ query, llm_provider: provider }),
          signal: abortControllerRef.current.signal,
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // The streaming will now be handled by SSE, so we just wait or handle the response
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

      setIsStreaming(false);
      currentMessageIdRef.current = null;
    } finally {
      abortControllerRef.current = null;
    }
  };

  return { streamResponse, isStreaming, cancelStream };
};
