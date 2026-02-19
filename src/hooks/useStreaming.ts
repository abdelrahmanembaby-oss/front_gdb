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
  const { subscribe } = useSSE();

  // Cancel any ongoing stream
  const cancelStream = useCallback(() => {
    if (abortControllerRef.current && sessionId) {
      api.post(`/agent/stream/abort`, null, {
        params: { session_id: sessionId },
      });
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
  }, [setMessages, sessionId]);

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
      additional_kwargs: { created_at: eventTime || new Date().toISOString() },
      ...overrides,
    }),
    []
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
            if (event.data.type === "custom_response_chunk") {
              // 🔹 Fix: If the current message already has tool calls, it means this custom event 
              // is likely a follow-up confirmation (like "Task started"). 
              // We force a new message bubble by clearing the current ref.
              if (currentMessageIdRef.current) {
                setMessages((prev) => {
                  const currentMsg = prev.find(m => m.id === currentMessageIdRef.current);
                  if (currentMsg && currentMsg.tool_calls && currentMsg.tool_calls.length > 0) {
                    currentMessageIdRef.current = null;
                  }
                  return prev;
                });
              }

              // First chunk — create the streaming message
              if (!currentMessageIdRef.current) {
                const msg = createBaseMessage(
                  {
                    content: event.data.chunk,
                    isStreaming: true,
                    isAnalyzing: false,
                    additional_kwargs: event.data.additional_kwargs || {},
                  },
                  event.data.created_at
                );
                setMessages((prev) => [...prev, msg]);
                currentMessageIdRef.current = msg.id;
              } else {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === currentMessageIdRef.current
                      ? { ...m, content: m.content + event.data.chunk, isStreaming: true }
                      : m
                  )
                );
              }
            } else if (event.data.type === "custom_response_end") {
              // Mark current message done, create next placeholder for the resumed stream
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === currentMessageIdRef.current
                    ? { ...m, isStreaming: false, additional_kwargs: { ...m.additional_kwargs, ...(event.data.additional_kwargs || {}) } }
                    : m
                )
              );
              const nextPlaceholder = createBaseMessage({}, event.data.created_at);
              setMessages((prev) => [...prev, nextPlaceholder]);
              currentMessageIdRef.current = nextPlaceholder.id;
            } else if (event.data.type === "custom_response") {
              // Fallback: legacy single-shot message (should not normally be hit)
              setMessages((prev) => [
                ...prev,
                createBaseMessage(
                  {
                    content: event.data.message,
                    isStreaming: false,
                    isAnalyzing: false,
                    additional_kwargs: event.data.additional_kwargs || {},
                  },
                  event.data.created_at
                ),
              ]);
              const nextPlaceholder = createBaseMessage({}, event.data.created_at);
              setMessages((prev) => [...prev, nextPlaceholder]);
              currentMessageIdRef.current = nextPlaceholder.id;
            }
            return;

          case "on_tool_start":
            // Auto-create placeholder if needed
            if (!currentMessageIdRef.current) {
              const placeholder = createBaseMessage(
                {
                  isStreaming: false,
                  isAnalyzing: true,
                },
                event.data.created_at
              );
              setMessages((prev) => [...prev, placeholder]);
              currentMessageIdRef.current = placeholder.id;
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
                content: JSON.stringify(event.data.output),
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

          case "on_chat_model_stream":
            const chunk = event.data?.chunk?.content || "";
            if (!currentMessageIdRef.current && chunk) {
              const placeholder = createBaseMessage(
                { content: chunk },
                event.data.created_at
              );
              setMessages((prev) => [...prev, placeholder]);
              currentMessageIdRef.current = placeholder.id;
            } else if (currentMessageIdRef.current) {
              setMessages((prev) =>
                prev.map((msg) => {
                  return msg.id === currentMessageIdRef.current
                    ? {
                        ...msg,
                        content: msg.content + chunk,
                        isStreaming: true,
                        isAnalyzing: false,
                        additional_kwargs: {
                          ...msg.additional_kwargs,
                          created_at:
                            event.data.created_at ||
                            msg.additional_kwargs?.created_at,
                        },
                      }
                    : msg;
                })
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
                        created_at:
                          event.data.created_at ||
                          msg.additional_kwargs?.created_at,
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
    [setMessages, addToolCall, createBaseMessage, onComplete]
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

      const [provider, model] = modelValue.includes(":")
        ? modelValue.split(":")
        : ["openai", modelValue];

      if (existingPlaceholderId) {
        currentMessageIdRef.current = existingPlaceholderId;
      } else {
        const initialMsg = createBaseMessage({}, new Date().toISOString());
        setMessages((prev) => [...prev, initialMsg]);
        currentMessageIdRef.current = initialMsg.id;
      }

      await api.post(
        `/agent/stream`,
        { query, llm_provider: provider, llm_model: model },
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
