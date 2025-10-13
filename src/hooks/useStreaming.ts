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
import { useSSE } from "./useSSE";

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
  }, [setMessages]);

  // Add a tool call
  const addToolCall = useCallback(
    (messageId: string, toolCall: ToolCall) => {
      if (pendingToolCallsRef.current.has(toolCall.id)) return;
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
      try {
        switch (event.event) {
          case "end":
            setMessages((prev) =>
              prev.map((msg) => ({
                ...msg,
                isStreaming: false,
                isAnalyzing: false,
              }))
            );
            setIsStreaming(false);
            onComplete?.();
            return;

          case "on_error":
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === currentMessageIdRef.current && msg.content === ""
                  ? {
                      ...msg,
                      content: `${event.data.message}`,
                      isStreaming: false,
                      isAnalyzing: false,
                      additional_kwargs: { isError: true },
                    }
                  : msg.type === "ai"
                  ? { ...msg, isStreaming: false, isAnalyzing: false }
                  : msg
              )
            );
            addToast({ title: "Streaming Error", color: "danger" });
            setIsStreaming(false);
            return;

          case "on_custom_event":
            if (event.name === "agent_response") {
              // Treat as single-shot AI message
              const customMsgId = crypto.randomUUID();
              setMessages((prev) => [
                ...prev,
                {
                  id: customMsgId,
                  type: "ai",
                  content: event.data.message,
                  isStreaming: false,
                  isAnalyzing: false,
                  additional_kwargs: { created_at: new Date().toISOString() },
                },
              ]);

              // Prepare next streaming message for subsequent tokens
              const newStreamingId = crypto.randomUUID();
              setMessages((prev) => [
                ...prev,
                {
                  id: newStreamingId,
                  type: "ai",
                  content: "",
                  isStreaming: true,
                  isAnalyzing: false,
                  tool_calls: [],
                  additional_kwargs: { created_at: new Date().toISOString() },
                },
              ]);

              currentMessageIdRef.current = newStreamingId;
            }
            return;

          case "on_tool_start":
            if (
              event.name &&
              event.data?.input &&
              event.run_id &&
              currentMessageIdRef.current
            ) {
              const toolCallId = event.data.input.tool_call_id || event.run_id;
              const toolCall: ToolCall = {
                id: toolCallId,
                name: event.name,
                args: event.data.input,
              };
              addToolCall(currentMessageIdRef.current, toolCall);
            } else {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageIdRef.current
                    ? { ...msg, isAnalyzing: true, isStreaming: false }
                    : msg
                )
              );
            }
            return;

          case "on_tool_end":
            const toolCallId = event.data.input.tool_call_id || event.run_id;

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

            setMessages((prev) =>
              prev.map((msg) =>
                msg.tool_calls?.some((tc) => tc.id === toolCallId)
                  ? { ...msg, isAnalyzing: false }
                  : msg
              )
            );

            // Start a new streaming AI message
            const nextAiId = crypto.randomUUID();
            setMessages((prev) => [
              ...prev,
              {
                id: nextAiId,
                type: "ai",
                content: "",
                isStreaming: true,
                isAnalyzing: false,
                tool_calls: [],
                additional_kwargs: { created_at: new Date().toISOString() },
              },
            ]);
            currentMessageIdRef.current = nextAiId;
            return;

          case "on_chat_model_stream":
            const content = event.data?.chunk?.content || "";
            if (currentMessageIdRef.current) {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageIdRef.current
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
    [setMessages, addToolCall, onComplete]
  );

  // Subscribe to SSE messages
  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  useEffect(() => {
    return () => {
      cancelStream(); // auto-abort on unmount
    };
  }, [cancelStream]);

  const streamResponse = async (sessionId: string, query: string, delay) => {
    if (isStreaming) cancelStream();

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();
    pendingToolCallsRef.current.clear();

    try {
      const token = localStorage.getItem("access_token");
      const provider = (
        localStorage.getItem(`llm_model_${sessionId}`) || "openai"
      ).split("/")[0];

      // Start a new streaming message
      const initialMessageId = crypto.randomUUID();
      currentMessageIdRef.current = initialMessageId;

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

      if (delay) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }

      await fetch(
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
    } catch (error) {
      if ((error as any).name === "AbortError") console.log("Stream aborted");
      else {
        console.error("Streaming error:", error);
        setMessages((prev) => [
          ...prev.map((msg) =>
            msg.type === "ai" && (msg.isStreaming || msg.isAnalyzing)
              ? { ...msg, isStreaming: false, isAnalyzing: false }
              : msg
          ),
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
        ]);
        addToast({ title: "Streaming Error", color: "danger" });
      }
      setIsStreaming(false);
    } finally {
      abortControllerRef.current = null;
    }
  };

  return { streamResponse, isStreaming, cancelStream };
};
