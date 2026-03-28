import { addToast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../axios/Axios";
import { selectAvailableModels } from "../redux/slices/sessionSlice";
import type { Message, ToolCall } from "../types/chat.types";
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
  const { id: sessionId } = useParams<{ id: string }>();
  const availableModels = useSelector(selectAvailableModels);

  const [isStreaming, setIsStreaming] = useState(false);
  const pendingToolCallsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const currentMessageIdRef = useRef<string | null>(null);
  const customResponseTimerRef = useRef<number | null>(null);
  const { subscribe } = useSSE();

  const clearCustomResponseTimer = useCallback(() => {
    if (customResponseTimerRef.current !== null) {
      window.clearInterval(customResponseTimerRef.current);
      customResponseTimerRef.current = null;
    }
  }, []);

  // Cancel any ongoing stream
  const cancelStream = useCallback(() => {
    if (abortControllerRef.current && sessionId) {
      api.post(`/agent/stream/abort`, null, {
        params: { session_id: sessionId },
      });
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    clearCustomResponseTimer();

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
  }, [setMessages, sessionId, clearCustomResponseTimer]);

  // Keep a ref of the session to detect changes
  const sessionRef = useRef(sessionId);

  useEffect(() => {
    if (sessionRef.current !== sessionId) {
      // Session changed externally
      sessionRef.current = sessionId;

      // Reset streaming state
      currentMessageIdRef.current = null;
      pendingToolCallsRef.current.clear();

      if (isStreaming) cancelStream();
    }
  }, [sessionId, isStreaming, cancelStream]);

  // Helper to create a base AI message
  const createBaseMessage = useCallback(
    (overrides: Partial<Message> = {}, eventTime?: string): Message => ({
      id: crypto.randomUUID(),
      type: "ai",
      content: "",
      isStreaming: true,
      isAnalyzing: false,
      tool_calls: [],
      additional_kwargs: { created_at: eventTime }, // No fallback to new Date()
      ...overrides,
    }),
    []
  );

  const ensureStreamingMessage = useCallback(
    (
      overrides: Partial<Message> = {},
      eventTime?: string,
      forceNewIfHasTools = false
    ) => {
      let targetId = currentMessageIdRef.current;

      if (targetId && forceNewIfHasTools) {
        setMessages((prev) => {
          const currentMsg = prev.find((m) => m.id === targetId);
          if (currentMsg?.tool_calls?.length) {
            targetId = null;
            currentMessageIdRef.current = null;
          }
          return prev;
        });
      }

      if (!targetId) {
        const msg = createBaseMessage(overrides, eventTime);
        setMessages((prev) => [...prev, msg]);
        currentMessageIdRef.current = msg.id;
        return msg.id;
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetId
            ? {
                ...m,
                ...overrides,
                additional_kwargs: {
                  ...m.additional_kwargs,
                  ...overrides.additional_kwargs,
                  created_at: eventTime || m.additional_kwargs?.created_at,
                },
              }
            : m
        )
      );

      return targetId;
    },
    [createBaseMessage, setMessages]
  );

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
    (event: any) => {
      // 🚀 Global User SSE Filter: Only process events for the current session
      if (event.session_id && event.session_id !== sessionId) {
        return;
      }

      try {
        switch (event.event_type) {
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
            if (event.data.type === "custom_response") {
              const messageText = event.data.message || "";
              const createdAt = event.data.created_at;
              const additional = event.data.additional_kwargs || {};

              clearCustomResponseTimer();

              const targetId = ensureStreamingMessage(
                {
                  content: "",
                  isStreaming: true,
                  isAnalyzing: false,
                  additional_kwargs: additional,
                },
                createdAt,
                true
              );

              if (!messageText) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === targetId ? { ...m, isStreaming: false } : m
                  )
                );
                currentMessageIdRef.current = null;
                return;
              }

              const words = messageText.split(" ");
              let index = 0;
              customResponseTimerRef.current = window.setInterval(() => {
                if (index >= words.length) {
                  clearCustomResponseTimer();
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === targetId ? { ...m, isStreaming: false } : m
                    )
                  );
                  currentMessageIdRef.current = null;
                  return;
                }
                const nextChunk = index === 0 ? words[index] : ` ${words[index]}`;
                index += 1;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === targetId
                      ? {
                          ...m,
                          content: m.content + nextChunk,
                          isStreaming: true,
                        }
                      : m
                  )
                );
              }, 25);
            }
            return;

          case "on_tool_start":
            // Auto-create placeholder if needed
            if (!currentMessageIdRef.current) {
              ensureStreamingMessage(
                { isStreaming: false, isAnalyzing: true },
                event.data.created_at
              );
            }

            if (
              event.data.name &&
              event.data?.input &&
              currentMessageIdRef.current
            ) {
              const toolCallId = event.data.id;
              const toolCall: ToolCall = {
                id: toolCallId,
                name: event.data.name,
                args: event.data.input,
              };
              addToolCall(currentMessageIdRef.current, toolCall);
            } else if (currentMessageIdRef.current) {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageIdRef.current
                    ? {
                        ...msg,
                        isAnalyzing: true,
                        isStreaming: false,
                        additional_kwargs: {
                          ...msg.additional_kwargs,
                          created_at:
                            event.data.created_at ||
                            msg.additional_kwargs?.created_at,
                        },
                      }
                    : msg
                )
              );
            }
            return;

          case "on_tool_end":
            const toolCallId = event.data.tool_call_id;

            if (event.data?.output) {
              const toolMsg: Message = {
                id: crypto.randomUUID(),
                type: "tool",
                content: event.data.output,
                tool_call_id: toolCallId,
                name: event.data?.name,
                additional_kwargs: {
                  created_at: event.data.created_at || new Date().toISOString(),
                },
              };
              setMessages((prev) => [...prev, toolMsg]);
            }

            setMessages((prev) =>
              prev.map((msg) =>
                msg.tool_calls?.some((tc) => tc.id === toolCallId)
                  ? {
                      ...msg,
                      isAnalyzing: false,
                      additional_kwargs: {
                        ...msg.additional_kwargs,
                        created_at:
                          event.data.created_at ||
                          msg.additional_kwargs?.created_at,
                      },
                    }
                  : msg
              )
            );

            // Prepare next streaming AI message
            const nextAiMsg = createBaseMessage({}, event.data.created_at);
            setMessages((prev) => [...prev, nextAiMsg]);
            currentMessageIdRef.current = nextAiMsg.id;
            return;

          case "on_agent_reasoning":
            const reasoningChunk = event.data?.chunk || "";
            if (reasoningChunk && currentMessageIdRef.current) {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageIdRef.current
                    ? {
                        ...msg,
                        reasoning: (msg.reasoning || "") + reasoningChunk,
                      }
                    : msg
                )
              );
            }
            return;

          case "on_chat_model_stream":
            const chunk = event.data?.chunk?.content || "";
            if (!currentMessageIdRef.current && chunk) {
              ensureStreamingMessage(
                { content: chunk, isStreaming: true, isAnalyzing: false },
                event.data.created_at
              );
            } else if (currentMessageIdRef.current) {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageIdRef.current
                    ? {
                        ...msg,
                        content: msg.content + chunk,
                        isStreaming: true,
                        isAnalyzing: false,
                      }
                    : msg
                )
              );
            }
            return;

          case "on_analyst_meta":
            const meta = event.data?.additional_kwargs || {};
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === currentMessageIdRef.current
                  ? {
                    ...msg,
                    additional_kwargs: {
                      ...(msg.additional_kwargs || {}),
                      ...meta,
                    },
                  }
                  : msg
              )
            );
            return;
        }
      } catch (error) {
        console.warn("Failed to process stream event:", event, error);
      }
    },
    [setMessages, addToolCall, createBaseMessage, ensureStreamingMessage, clearCustomResponseTimer, onComplete]
  );

  // Subscribe to SSE messages
  useEffect(() => subscribe(handleSSEMessage), [subscribe, handleSSEMessage]);

  useEffect(() => {
    return () => {
      cancelStream(); // cleanup when component unmounts
    };
  }, [cancelStream]);

  const streamResponse = async (
    query: string,
    existingPlaceholderId?: string
  ) => {
    if (isStreaming) cancelStream();

    setIsStreaming(true);
    abortControllerRef.current = new AbortController();
    pendingToolCallsRef.current.clear();

    try {
      const storedModel = sessionId
        ? localStorage.getItem(`llm_model_${sessionId}`)
        : null;
      const fallbackModel = availableModels[0]?.value || "openai:gpt-4.1";
      const hasStored = storedModel
        ? availableModels.some((model) => model.value === storedModel)
        : false;
      const modelValue = hasStored ? storedModel : fallbackModel;

      if (sessionId && (!storedModel || !hasStored) && modelValue) {
        localStorage.setItem(`llm_model_${sessionId}`, modelValue);
      }

      if (existingPlaceholderId) {
        currentMessageIdRef.current = existingPlaceholderId;
      } else {
        const initialMsg = createBaseMessage({}, new Date().toISOString());
        setMessages((prev) => [...prev, initialMsg]);
        currentMessageIdRef.current = initialMsg.id;
      }

      await api.post(
        `/agent/stream`,
        { query, llm_model: modelValue },
        {
          params: { session_id: sessionId },
          signal: abortControllerRef.current.signal,
        }
      );

      // 🔹 Fallback: If the request finished successfully, ensure streaming is marked as done
      // even if the SSE 'end' event was missed due to network jitter.
      setMessages((prev) =>
        prev.map((msg) =>
          msg.isStreaming || msg.isAnalyzing
            ? { ...msg, isStreaming: false, isAnalyzing: false }
            : msg
        )
      );
      setIsStreaming(false);
    } catch (error: any) {
      if (error.name === "CanceledError") console.log("Stream aborted");
      else {
        console.error("Streaming error:", error);
        setMessages((prev) => [
          ...prev.map((msg) =>
            msg.type === "ai" && (msg.isStreaming || msg.isAnalyzing)
              ? { ...msg, isStreaming: false, isAnalyzing: false }
              : msg
          ),
          createBaseMessage({
            content: genericStreamErrorMessage,
            isStreaming: false,
            isAnalyzing: false,
            additional_kwargs: { isError: true },
          }),
        ]);
        addToast({ title: "Streaming Error", color: "danger" });
      }
      setIsStreaming(false);
    } finally {
      abortControllerRef.current = null;
      // No setIsStreaming(false) here to avoid race with the state updates above
    }
  };

  return { streamResponse, isStreaming, cancelStream };
};
