import { addToast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import api from "../axios/Axios";
import type { Message, MessagePhase, ToolCall } from "../types/chat.types";
import { selectSelectedProvider } from "../redux/slices/sessionSlice";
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
  pendingEnd: boolean;
  suppressReasoningPlaceholder: boolean;
  pendingReasoning: string;
  preResumeMessageCount: number;
};

const createSessionStreamingState = (): SessionStreamingState => ({
  abortController: null,
  currentMessageId: null,
  currentMessageHasTools: false,
  pendingToolCalls: new Set<string>(),
  customResponseTimer: null,
  backgroundNotified: false,
  pendingEnd: false,
  suppressReasoningPlaceholder: false,
  pendingReasoning: "",
  preResumeMessageCount: 0,
});

const phaseFlags = (phase: MessagePhase) => ({
  phase,
  isStreaming: phase === "thinking" || phase === "reasoning" || phase === "streaming",
  isAnalyzing: phase === "tool_running",
});

export const useStreaming = ({
  updateSessionMessages,
  getSessionMessages,
  getCurrentSessionId,
  getSessionName,
  onComplete,
}: UseStreamingProps): UseStreamingReturn => {
  const [streamingBySession, setStreamingBySession] = useState<Record<string, boolean>>({});
  const streamingStateRef = useRef<Map<string, SessionStreamingState>>(new Map());
  const { subscribe, isConnected } = useSSE();
  const selectedProvider = useSelector(selectSelectedProvider);
  
  // Track connection state in a ref to check from within async callbacks
  const isConnectedRef = useRef(isConnected);
  useEffect(() => {
    isConnectedRef.current = isConnected;
  }, [isConnected]);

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

  const recoverResumedResponse = useCallback(
    async (sessionId: string, preResumeMessageCount: number) => {
      try {
        const res = await api.get<{ messages: Message[] }>("/agent/messages", {
          params: { session_id: sessionId },
        });
        const fetchedMessages = res.data.messages || [];

        if (fetchedMessages.length > preResumeMessageCount) {
          updateSessionMessages(sessionId, (prev) =>
            fetchedMessages.length >= prev.length ? fetchedMessages : prev
          );
          return true;
        }
      } catch (error) {
        console.warn("Failed to recover resumed response from persisted messages", error);
      }

      const currentMessages = getSessionMessages(sessionId);
      const hasVisibleAi = currentMessages.some(
        (msg) =>
          msg.type === "ai" &&
          !msg.additional_kwargs?.is_task_update &&
          !!msg.content
      );

      if (!hasVisibleAi) {
        updateSessionMessages(sessionId, (prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            type: "ai",
            content: "The task finished, but the assistant did not produce a visible response.",
            ...phaseFlags("error"),
            additional_kwargs: {
              created_at: new Date().toISOString(),
              isError: true,
            },
          },
        ]);
      }

      return false;
    },
    [getSessionMessages, updateSessionMessages]
  );

  const markAllStreamingMessagesDone = useCallback(
    (sessionId: string, interrupted = false) => {
      updateSessionMessages(sessionId, (prev) =>
        prev.map((msg) =>
          msg.isStreaming || msg.isAnalyzing
            ? {
                ...msg,
                ...phaseFlags(interrupted ? "error" : "done"),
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

  const finalizeStream = useCallback(
    async (sessionId: string) => {
      const state = getSessionState(sessionId);
      const shouldRecoverResumedResponse =
        state.suppressReasoningPlaceholder && !state.currentMessageId;
      const preResumeMessageCount = state.preResumeMessageCount;

      if (shouldRecoverResumedResponse) {
        await recoverResumedResponse(sessionId, preResumeMessageCount);
      }

      markAllStreamingMessagesDone(sessionId);
      setSessionStreaming(sessionId, false);
      state.currentMessageId = null;
      state.currentMessageHasTools = false;
      state.pendingToolCalls.clear();
      state.pendingEnd = false;
      state.suppressReasoningPlaceholder = false;
      state.pendingReasoning = "";
      state.preResumeMessageCount = 0;
      clearCustomResponseTimer(sessionId);
      notifyBackgroundMessage(sessionId);
      onComplete?.(sessionId);
    },
    [
      clearCustomResponseTimer,
      getSessionState,
      markAllStreamingMessagesDone,
      notifyBackgroundMessage,
      onComplete,
      recoverResumedResponse,
      setSessionStreaming,
    ]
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
      state.pendingEnd = false;
      state.suppressReasoningPlaceholder = false;
      state.pendingReasoning = "";
      state.preResumeMessageCount = 0;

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
      ...phaseFlags("thinking"),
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
                ...phaseFlags("tool_running"),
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
          case "AGENT_RESUME_STARTED":
            state.suppressReasoningPlaceholder = true;
            state.preResumeMessageCount = getSessionMessages(targetSessionId).length;
            return;

          case "AGENT_VISIBLE_RESPONSE_STARTED":
            state.suppressReasoningPlaceholder = false;
            return;

          case "end":
            if (state.customResponseTimer !== null) {
              state.pendingEnd = true;
              return;
            }
            void finalizeStream(targetSessionId);
            return;

          case "on_error":
            updateSessionMessages(targetSessionId, (prev) =>
              prev.map((msg) =>
                msg.id === state.currentMessageId && msg.content === ""
                  ? {
                      ...msg,
                      content: `${event.data.message}`,
                      ...phaseFlags("error"),
                      additional_kwargs: { isError: true },
                    }
                  : msg.type === "ai"
                    ? { ...msg, ...phaseFlags("error") }
                    : msg
              )
            );
            addToast({ title: "Streaming Error", color: "danger" });
            setSessionStreaming(targetSessionId, false);
            state.currentMessageId = null;
            state.currentMessageHasTools = false;
            state.pendingToolCalls.clear();
            state.pendingEnd = false;
            state.suppressReasoningPlaceholder = false;
            state.pendingReasoning = "";
            clearCustomResponseTimer(targetSessionId);
            return;

          case "on_custom_event":
            if (event.data.type === "subagent_start") {
              // Mark the find_external_geodata tool call as having an active subagent
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
                    ? {
                        ...msg,
                        tool_calls: (msg.tool_calls || []).map((tc) =>
                          tc.name === "find_external_geodata"
                            ? {
                                ...tc,
                                subagentState: {
                                  active: true,
                                  step: "Researching best data source…",
                                },
                              }
                            : tc
                        ),
                      }
                    : msg
                )
              );
              return;
            }

            if (event.data.type === "subagent_search") {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
                    ? {
                        ...msg,
                        tool_calls: (msg.tool_calls || []).map((tc) =>
                          tc.name === "find_external_geodata"
                            ? {
                                ...tc,
                                subagentState: {
                                  active: true,
                                  step: "Searching…",
                                  searchQuery: event.data.query,
                                },
                              }
                            : tc
                        ),
                      }
                    : msg
                )
              );
              return;
            }

            if (event.data.type === "subagent_end") {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) => ({
                  ...msg,
                  tool_calls: (msg.tool_calls || []).map((tc) =>
                    tc.name === "find_external_geodata"
                      ? { ...tc, subagentState: { active: false, step: "Done" } }
                      : tc
                  ),
                }))
              );
              return;
            }

            if (event.data.type === "custom_response") {
              const messageText = event.data.message || "";
              const createdAt = event.data.created_at;
              const additional = event.data.additional_kwargs || {};

              clearCustomResponseTimer(targetSessionId);

              const targetId = ensureStreamingMessage(
                targetSessionId,
                {
                  content: "",
                  ...phaseFlags("streaming"),
                  additional_kwargs: additional,
                },
                createdAt,
                true
              );

              if (!messageText) {
                updateSessionMessages(targetSessionId, (prev) =>
                  prev.map((m) =>
                    m.id === targetId ? { ...m, ...phaseFlags("done") } : m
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
                      m.id === targetId ? { ...m, ...phaseFlags("done") } : m
                    )
                  );
                  state.currentMessageId = null;
                  if (state.pendingEnd) {
                    void finalizeStream(targetSessionId);
                  }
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
                          ...phaseFlags("streaming"),
                        }
                      : m
                  )
                );
              }, 25);
            }
            return;

          case "on_tool_start":
            if (state.suppressReasoningPlaceholder) {
              state.suppressReasoningPlaceholder = false;
            }

            if (!state.currentMessageId) {
              ensureStreamingMessage(
                targetSessionId,
                { ...phaseFlags("tool_running") },
                event.data.created_at
              );
            }

            if (event.data.name && state.currentMessageId) {
              addToolCall(targetSessionId, state.currentMessageId, {
                id: event.data.id,
                name: event.data.name,
                args: event.data.input ?? {},
              });
            } else if (state.currentMessageId) {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
                    ? {
                        ...msg,
                        ...phaseFlags("tool_running"),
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
            state.pendingToolCalls.delete(toolCallId);

            // Optimistically insert the tool result message so the user sees
            // it immediately rather than waiting for the post-stream re-fetch.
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
              updateSessionMessages(targetSessionId, (prev) => [
                ...prev,
                toolMsg,
              ]);
            }

            // Clear isAnalyzing on the AI message that owns this tool call.
            // Do NOT set isStreaming=true here — the final response goes into
            // a fresh placeholder created below, not back into this message.
            updateSessionMessages(targetSessionId, (prev) =>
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

            // Reset and create a fresh thinking placeholder so the user sees
            // movement while the LLM processes the tool result.
            state.currentMessageId = null;
            state.currentMessageHasTools = false;
            ensureStreamingMessage(targetSessionId, { ...phaseFlags("thinking") }, event.data.created_at);
            return;
          }

          case "on_agent_reasoning": {
            const reasoningChunk = event.data?.chunk || "";
            if (reasoningChunk && !state.currentMessageId && state.suppressReasoningPlaceholder) {
              state.pendingReasoning += reasoningChunk;
              return;
            }
            if (reasoningChunk && !state.currentMessageId) {
              ensureStreamingMessage(
                targetSessionId,
                {
                  content: "",
                  ...phaseFlags("reasoning"),
                  ...(state.pendingReasoning ? { reasoning: state.pendingReasoning } : {}),
                },
                event.data.created_at
              );
              state.pendingReasoning = "";
            }
            if (reasoningChunk && state.currentMessageId) {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
                    ? {
                        ...msg,
                        ...(msg.phase === "thinking" ? phaseFlags("reasoning") : {}),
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
                {
                  content: chunk,
                  ...phaseFlags("streaming"),
                  ...(state.pendingReasoning ? { reasoning: state.pendingReasoning } : {}),
                },
                event.data.created_at
              );
              state.pendingReasoning = "";
            } else if (state.currentMessageId) {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === state.currentMessageId
                    ? {
                        ...msg,
                        content: msg.content + chunk,
                        ...phaseFlags("streaming"),
                      }
                    : msg
                )
              );
            }

            return;
          }

          case "on_analyst_meta": {
            const meta = event.data?.additional_kwargs || {};
            const selectedModel =
              event.data?.selected_model ??
              meta.selected_model ??
              null;
            const routingCategory =
              event.data?.routing_category ??
              meta.routing_category ??
              null;
            const routingReasoning =
              event.data?.routing_reasoning ??
              meta.routing_reasoning ??
              null;
            updateSessionMessages(targetSessionId, (prev) =>
              prev.map((msg) =>
                msg.id === state.currentMessageId
                  ? {
                      ...msg,
                      selected_model: selectedModel,
                      routing_category: routingCategory,
                      routing_reasoning: routingReasoning,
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
      finalizeStream,
      getSessionMessages,
      getSessionState,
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

      // 🚀 SMART WAIT: Ensure SSE is connected before starting the backend
      if (!isConnectedRef.current) {
        addToast({
          title: "Connecting to server...",
          description: "One moment while we establish a secure connection.",
          color: "warning",
        });

        // Loop and check the REF (updated via useEffect) to see if we've reconnected
        let waitAttempts = 0;
        while (!isConnectedRef.current && waitAttempts < 6) {
          // Poll every 500ms (Total wait: 3 seconds)
          await new Promise((resolve) => setTimeout(resolve, 500));
          waitAttempts++;
        }

        // If after waiting we are still disconnected, show error and stop
        if (!isConnectedRef.current) {
          addToast({
            title: "Connection Failed",
            description: "Please check your internet and try again.",
            color: "danger",
          });
          return;
        }
      }

      if (isSessionStreaming(sessionId)) {
        cancelStream(sessionId);
      }

      const state = getSessionState(sessionId);
      state.backgroundNotified = false;
      state.suppressReasoningPlaceholder = false;
      state.pendingReasoning = "";
      state.preResumeMessageCount = 0;
      state.abortController = new AbortController();
      state.pendingToolCalls.clear();
      setSessionStreaming(sessionId, true);

      try {
        if (existingPlaceholderId) {
          state.currentMessageId = existingPlaceholderId;
        } else {
          const initialMsg = createBaseMessage({}, new Date().toISOString());
          updateSessionMessages(sessionId, (prev) => [...prev, initialMsg]);
          state.currentMessageId = initialMsg.id;
        }

        await api.post(
          `/agent/stream`,
          { 
            query,
            provider: selectedProvider || undefined 
          },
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
                ? { ...msg, ...phaseFlags("error") }
                : msg
            ),
            createBaseMessage({
              content: genericStreamErrorMessage,
              ...phaseFlags("error"),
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
      cancelStream,
      createBaseMessage,
      getCurrentSessionId,
      getSessionState,
      isConnected,
      isSessionStreaming,
      markAllStreamingMessagesDone,
      selectedProvider,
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
