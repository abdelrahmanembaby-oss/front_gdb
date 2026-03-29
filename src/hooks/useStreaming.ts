import { addToast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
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

type SessionStreamingState = {
  abortController: AbortController | null;
  currentMessageId: string | null;
  currentMessageHasTools: boolean;
  pendingToolCalls: Set<string>;
  customResponseTimer: number | null;
  backgroundNotified: boolean;
};

const createSessionStreamingState = (): SessionStreamingState => ({
  abortController: null,
  currentMessageId: null,
  currentMessageHasTools: false,
  pendingToolCalls: new Set<string>(),
  customResponseTimer: null,
  backgroundNotified: false,
});

export const useStreaming = ({
  updateSessionMessages,
  getCurrentSessionId,
  getSessionName,
  onComplete,
}: UseStreamingProps): UseStreamingReturn => {
  const availableModels = useSelector(selectAvailableModels);
  const [streamingBySession, setStreamingBySession] = useState<Record<string, boolean>>({});
  const streamingStateRef = useRef<Map<string, SessionStreamingState>>(new Map());
  const { subscribe } = useSSE();

  const getSessionState = useCallback((sessionId: string) => {
    let state = streamingStateRef.current.get(sessionId);
    if (!state) {
      state = createSessionStreamingState();
      streamingStateRef.current.set(sessionId, state);
    }
    return state;
  }, []);

  const setSessionStreaming = useCallback((sessionId: string, value: boolean) => {
    setStreamingBySession((prev) => {
      if (!value && !prev[sessionId]) return prev;
      if (prev[sessionId] === value) return prev;
      return value ? { ...prev, [sessionId]: true } : { ...prev, [sessionId]: false };
    });
  }, []);

  const clearCustomResponseTimer = useCallback(
    (sessionId: string) => {
      const state = getSessionState(sessionId);
      if (state.customResponseTimer !== null) {
        window.clearInterval(state.customResponseTimer);
        state.customResponseTimer = null;
      }
    },
    [getSessionState]
  );

  const markAllStreamingMessagesDone = useCallback(
    (sessionId: string, interrupted = false) => {
      updateSessionMessages(sessionId, (prev) =>
        prev.map((msg) =>
          msg.isStreaming || msg.isAnalyzing
            ? {
                ...msg,
                isStreaming: false,
                isAnalyzing: false,
                ...(interrupted ? { interrupted: true } : {}),
              }
            : msg
        )
      );
    },
    [updateSessionMessages]
  );

  const notifyBackgroundMessage = useCallback(
    (sessionId: string) => {
      const currentSessionId = getCurrentSessionId();
      if (!sessionId || sessionId === currentSessionId) return;

      const state = getSessionState(sessionId);
      if (state.backgroundNotified) return;

      state.backgroundNotified = true;
      const sessionName = getSessionName?.(sessionId);
      addToast({
        title: "Message received in another chat",
        description: sessionName
          ? `A new message arrived in "${sessionName}".`
          : "A new message arrived in a previous chat.",
        color: "primary",
      });
    },
    [getCurrentSessionId, getSessionName, getSessionState]
  );

  const cancelStream = useCallback(
    (targetSessionId?: string) => {
      const sessionId = targetSessionId || getCurrentSessionId();
      if (!sessionId) return;

      const state = getSessionState(sessionId);

      if (state.abortController) {
        api.post(`/agent/stream/abort`, null, {
          params: { session_id: sessionId },
        });
        state.abortController.abort();
        state.abortController = null;
      }

      clearCustomResponseTimer(sessionId);
      state.currentMessageId = null;
      state.currentMessageHasTools = false;
      state.pendingToolCalls.clear();

      markAllStreamingMessagesDone(sessionId, true);
      setSessionStreaming(sessionId, false);
    },
    [
      clearCustomResponseTimer,
      getCurrentSessionId,
      getSessionState,
      markAllStreamingMessagesDone,
      setSessionStreaming,
    ]
  );

  const clearSessionState = useCallback(
    (sessionId: string) => {
      const state = streamingStateRef.current.get(sessionId);
      if (!state) return;

      if (state.abortController) {
        state.abortController.abort();
      }

      if (state.customResponseTimer !== null) {
        window.clearInterval(state.customResponseTimer);
      }

      streamingStateRef.current.delete(sessionId);
      setStreamingBySession((prev) => {
        if (!(sessionId in prev)) return prev;
        const next = { ...prev };
        delete next[sessionId];
        return next;
      });
    },
    []
  );

  const createBaseMessage = useCallback(
    (overrides: Partial<Message> = {}, eventTime?: string): Message => ({
      id: crypto.randomUUID(),
      type: "ai",
      content: "",
      isStreaming: true,
      isAnalyzing: false,
      tool_calls: [],
      additional_kwargs: { created_at: eventTime },
      ...overrides,
    }),
    []
  );

  const ensureStreamingMessage = useCallback(
    (
      sessionId: string,
      overrides: Partial<Message> = {},
      eventTime?: string,
      forceNewIfHasTools = false
    ) => {
      const state = getSessionState(sessionId);
      let targetId = state.currentMessageId;

      // Use the tracked flag instead of reading from messages state
      if (targetId && forceNewIfHasTools && state.currentMessageHasTools) {
        targetId = null;
        state.currentMessageId = null;
        state.currentMessageHasTools = false;
      }

      if (!targetId) {
        const msg = createBaseMessage(overrides, eventTime);
        updateSessionMessages(sessionId, (prev) => [...prev, msg]);
        state.currentMessageId = msg.id;
        state.currentMessageHasTools = false;
        return msg.id;
      }

      updateSessionMessages(sessionId, (prev) =>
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
    [createBaseMessage, getSessionState, updateSessionMessages]
  );

  const addToolCall = useCallback(
    (sessionId: string, messageId: string, toolCall: ToolCall) => {
      const state = getSessionState(sessionId);
      if (state.pendingToolCalls.has(toolCall.id)) return;
      state.pendingToolCalls.add(toolCall.id);
      state.currentMessageHasTools = true;

      updateSessionMessages(sessionId, (prev) =>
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
    [getSessionState, updateSessionMessages]
  );

  const handleSSEMessage = useCallback(
    (event: StreamEvent | any) => {
      const targetSessionId = event.session_id;
      if (!targetSessionId) return;

      const state = getSessionState(targetSessionId);

      try {
        switch (event.event_type) {
          case "end":
            markAllStreamingMessagesDone(targetSessionId);
            setSessionStreaming(targetSessionId, false);
            state.currentMessageId = null;
            state.currentMessageHasTools = false;
            clearCustomResponseTimer(targetSessionId);
            notifyBackgroundMessage(targetSessionId);
            onComplete?.(targetSessionId);
            return;

          case "on_error":
            updateSessionMessages(targetSessionId, (prev) =>
              prev.map((msg) =>
                msg.id === state.currentMessageId && msg.content === ""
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
            setSessionStreaming(targetSessionId, false);
            state.currentMessageId = null;
            state.currentMessageHasTools = false;
            clearCustomResponseTimer(targetSessionId);
            return;

          case "on_custom_event":
            if (event.data.type === "custom_response") {
              const messageText = event.data.message || "";
              const createdAt = event.data.created_at;
              const additional = event.data.additional_kwargs || {};

              clearCustomResponseTimer(targetSessionId);

              const targetId = ensureStreamingMessage(
                targetSessionId,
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
                updateSessionMessages(targetSessionId, (prev) =>
                  prev.map((m) =>
                    m.id === targetId ? { ...m, isStreaming: false } : m
                  )
                );
                state.currentMessageId = null;
                return;
              }

              const words = messageText.split(" ");
              let index = 0;
              state.customResponseTimer = window.setInterval(() => {
                if (index >= words.length) {
                  clearCustomResponseTimer(targetSessionId);
                  updateSessionMessages(targetSessionId, (prev) =>
                    prev.map((m) =>
                      m.id === targetId ? { ...m, isStreaming: false } : m
                    )
                  );
                  state.currentMessageId = null;
                  return;
                }

                const nextChunk = index === 0 ? words[index] : ` ${words[index]}`;
                index += 1;
                updateSessionMessages(targetSessionId, (prev) =>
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
            if (!state.currentMessageId) {
              ensureStreamingMessage(
                targetSessionId,
                { isStreaming: false, isAnalyzing: true },
                event.data.created_at
              );
            }

            if (event.data.name && event.data?.input && state.currentMessageId) {
              const toolCall: ToolCall = {
                id: event.data.id,
                name: event.data.name,
                args: event.data.input,
              };
              addToolCall(targetSessionId, state.currentMessageId, toolCall);
            } else if (state.currentMessageId) {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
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

          case "on_tool_end": {
            const toolCallId = event.data.tool_call_id;

            // Only create a new placeholder if there isn't one already.
            // This prevents orphaned empty messages when multiple tools complete
            // in quick succession (parallel tool calls).
            const needsPlaceholder = !state.currentMessageId;
            const nextAiMsg = needsPlaceholder
              ? createBaseMessage({}, event.data.created_at)
              : null;

            updateSessionMessages(targetSessionId, (prev) => {
              // Step 1: optionally append the tool output message
              const withTool = event.data?.output
                ? [
                    ...prev,
                    {
                      id: crypto.randomUUID(),
                      type: "tool" as const,
                      content: event.data.output,
                      tool_call_id: toolCallId,
                      name: event.data?.name,
                      additional_kwargs: {
                        created_at: event.data.created_at || new Date().toISOString(),
                      },
                    },
                  ]
                : prev;

              // Step 2: clear isAnalyzing on the parent message
              const withUpdated = withTool.map((msg) =>
                msg.tool_calls?.some((tc) => tc.id === toolCallId)
                  ? {
                      ...msg,
                      isAnalyzing: false,
                      additional_kwargs: {
                        ...msg.additional_kwargs,
                        created_at:
                          event.data.created_at || msg.additional_kwargs?.created_at,
                      },
                    }
                  : msg
              );

              // Step 3: optionally append the new AI placeholder
              return nextAiMsg ? [...withUpdated, nextAiMsg] : withUpdated;
            });

            if (nextAiMsg) {
              state.currentMessageId = nextAiMsg.id;
            }
            state.currentMessageHasTools = false;
            return;
          }

          case "on_agent_reasoning": {
            const reasoningChunk = event.data?.chunk || "";
            if (reasoningChunk && state.currentMessageId) {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
                    ? {
                        ...msg,
                        reasoning: (msg.reasoning || "") + reasoningChunk,
                      }
                    : msg
                )
              );
            }
            return;
          }

          case "on_chat_model_stream": {
            const chunk = event.data?.chunk?.content || "";
            if (!state.currentMessageId && chunk) {
              ensureStreamingMessage(
                targetSessionId,
                { content: chunk, isStreaming: true, isAnalyzing: false },
                event.data.created_at
              );
            } else if (state.currentMessageId) {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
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
          }

          case "on_analyst_meta": {
            const meta = event.data?.additional_kwargs || {};
            updateSessionMessages(targetSessionId, (prev) =>
              prev.map((msg) =>
                msg.id === state.currentMessageId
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
        }
      } catch (error) {
        console.warn("Failed to process stream event:", event, error);
      }
    },
    [
      addToolCall,
      clearCustomResponseTimer,
      createBaseMessage,
      ensureStreamingMessage,
      getSessionState,
      markAllStreamingMessagesDone,
      notifyBackgroundMessage,
      onComplete,
      setSessionStreaming,
      updateSessionMessages,
    ]
  );

  useEffect(() => subscribe(handleSSEMessage), [subscribe, handleSSEMessage]);

  useEffect(() => {
    return () => {
      streamingStateRef.current.forEach((state, sessionId) => {
        if (state.abortController) {
          state.abortController.abort();
        }
        clearCustomResponseTimer(sessionId);
      });
    };
  }, [clearCustomResponseTimer]);

  const isSessionStreaming = useCallback(
    (sessionId?: string) => {
      if (!sessionId) return false;
      return !!streamingBySession[sessionId];
    },
    [streamingBySession]
  );

  const streamResponse = useCallback(
    async (
      query: string,
      existingPlaceholderId?: string,
      targetSessionId?: string
    ) => {
      const sessionId = targetSessionId || getCurrentSessionId();
      if (!sessionId) return;

      if (isSessionStreaming(sessionId)) {
        cancelStream(sessionId);
      }

      const state = getSessionState(sessionId);
      state.backgroundNotified = false;
      state.abortController = new AbortController();
      state.pendingToolCalls.clear();
      setSessionStreaming(sessionId, true);

      try {
        const storedModel = localStorage.getItem(`llm_model_${sessionId}`);
        const fallbackModel = availableModels[0]?.value || "openai:gpt-4.1";
        const hasStored = storedModel
          ? availableModels.some((model) => model.value === storedModel)
          : false;
        const modelValue = hasStored ? storedModel : fallbackModel;

        if ((!storedModel || !hasStored) && modelValue) {
          localStorage.setItem(`llm_model_${sessionId}`, modelValue);
        }

        if (existingPlaceholderId) {
          state.currentMessageId = existingPlaceholderId;
        } else {
          const initialMsg = createBaseMessage({}, new Date().toISOString());
          updateSessionMessages(sessionId, (prev) => [...prev, initialMsg]);
          state.currentMessageId = initialMsg.id;
        }

        await api.post(
          `/agent/stream`,
          { query, llm_model: modelValue },
          {
            params: { session_id: sessionId },
            signal: state.abortController.signal,
          }
        );

        markAllStreamingMessagesDone(sessionId);
        setSessionStreaming(sessionId, false);
      } catch (error: any) {
        if (error.name === "CanceledError") {
          console.log("Stream aborted");
        } else {
          console.error("Streaming error:", error);
          updateSessionMessages(sessionId, (prev) => [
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
          setSessionStreaming(sessionId, false);
        }
      } finally {
        state.abortController = null;
      }
    },
    [
      availableModels,
      cancelStream,
      createBaseMessage,
      getCurrentSessionId,
      getSessionState,
      isSessionStreaming,
      markAllStreamingMessagesDone,
      setSessionStreaming,
      updateSessionMessages,
    ]
  );

  return {
    streamResponse,
    isStreaming: isSessionStreaming(getCurrentSessionId()),
    isSessionStreaming,
    cancelStream,
    clearSessionState,
  };
};
