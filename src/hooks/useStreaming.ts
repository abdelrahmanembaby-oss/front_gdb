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
  currentMessageId: string | null;
  currentMessageHasTools: boolean;
  pendingToolCalls: Set<string>;
  messageMetadata: Record<string, any>;
};

const createSessionStreamingState = (): SessionStreamingState => ({
  currentMessageId: null,
  currentMessageHasTools: false,
  pendingToolCalls: new Set<string>(),
  messageMetadata: {},
});

const phaseFlags = (phase: MessagePhase) => ({
  phase,
  isStreaming: phase === "thinking" || phase === "streaming",
  isAnalyzing: phase === "tool_running",
});

export const useStreaming = ({
  updateSessionMessages,
  getSessionMessages,
  getCurrentSessionId,
  onComplete,
}: UseStreamingProps): UseStreamingReturn => {
  const [streamingBySession, setStreamingBySession] = useState<Record<string, boolean>>({});
  const streamingStateRef = useRef<Map<string, SessionStreamingState>>(new Map());
  const { subscribe } = useSSE();
  const selectedProvider = useSelector(selectSelectedProvider);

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
      if (prev[sessionId] === value) return prev;
      return value ? { ...prev, [sessionId]: true } : { ...prev, [sessionId]: false };
    });
  }, []);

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

  const retireTransientPlaceholders = useCallback(
    (sessionId: string, keepMessageId?: string | null) => {
      updateSessionMessages(sessionId, (prev) =>
        prev.map((msg) => {
          const isTransientAi =
            msg.type === "ai" &&
            (msg.isStreaming || msg.isAnalyzing) &&
            typeof msg.content === "string" &&
            msg.content.length === 0;

          if (!isTransientAi || msg.id === keepMessageId) return msg;
          return { ...msg, ...phaseFlags("done") };
        })
      );
    },
    [updateSessionMessages]
  );

  const finalizeStream = useCallback(
    (sessionId: string) => {
      const state = getSessionState(sessionId);
      markAllStreamingMessagesDone(sessionId);
      setSessionStreaming(sessionId, false);
      state.currentMessageId = null;
      state.currentMessageHasTools = false;
      state.pendingToolCalls.clear();
      onComplete?.(sessionId);
    },
    [getSessionState, markAllStreamingMessagesDone, onComplete, setSessionStreaming]
  );

  const isSessionStreaming = useCallback(
    (sessionId?: string) => {
      if (!sessionId) return false;
      return !!streamingBySession[sessionId];
    },
    [streamingBySession]
  );

  const createBaseMessage = useCallback(
    (overrides: Partial<Message> = {}, eventTime?: string): Message => {
      const mergedAdditionalKwargs = {
        created_at: eventTime,
        ...(overrides.additional_kwargs || {}),
      };

      return {
        id: crypto.randomUUID(),
        type: "ai",
        content: "",
        ...phaseFlags("thinking"),
        tool_calls: [],
        ...overrides,
        additional_kwargs: mergedAdditionalKwargs,
      };
    },
    []
  );

  const cancelStream = useCallback(
    (targetSessionId?: string) => {
      const sessionId = targetSessionId || getCurrentSessionId();
      if (!sessionId) return;

      if (isSessionStreaming(sessionId)) {
        api.post(`/agent/stream/abort`, null, {
          params: { session_id: sessionId },
        });
      }

      const state = getSessionState(sessionId);
      state.currentMessageId = null;
      state.currentMessageHasTools = false;
      state.pendingToolCalls.clear();
      state.messageMetadata = {};

      markAllStreamingMessagesDone(sessionId, true);
      setSessionStreaming(sessionId, false);
    },
    [
      getCurrentSessionId,
      getSessionState,
      isSessionStreaming,
      markAllStreamingMessagesDone,
      setSessionStreaming,
    ]
  );

  const clearSessionState = useCallback(
    (sessionId: string) => {
      const state = streamingStateRef.current.get(sessionId);
      if (!state) return;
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

  const ensureStreamingMessage = useCallback(
    (
      sessionId: string,
      overrides: Partial<Message> = {},
      eventTime?: string,
      forceNewIfHasTools = false
    ) => {
      const state = getSessionState(sessionId);
      let targetId = state.currentMessageId;

      if (targetId && forceNewIfHasTools && state.currentMessageHasTools) {
        targetId = null;
        state.currentMessageId = null;
        state.currentMessageHasTools = false;
      }

      if (!targetId) {
        const msg = createBaseMessage(overrides, eventTime);
        msg.additional_kwargs = {
          ...state.messageMetadata,
          ...(msg.additional_kwargs || {}),
        };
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
                  ...state.messageMetadata,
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
          case "TASK_STATE": {
            const taskStatus = event.data?.status;
            if (taskStatus === "PENDING" || taskStatus === "PROGRESS") {
              retireTransientPlaceholders(targetSessionId);
            }
            return;
          }

          case "AGENT_RESUME_STARTED":
            if (!state.currentMessageId) {
              ensureStreamingMessage(targetSessionId, { ...phaseFlags("thinking") });
              setSessionStreaming(targetSessionId, true);
            }
            return;

          case "AGENT_VISIBLE_RESPONSE_STARTED":
            retireTransientPlaceholders(targetSessionId, state.currentMessageId);
            return;

          case "end":
            finalizeStream(targetSessionId);
            return;

          case "on_error": {
            const targetId = state.currentMessageId;
            updateSessionMessages(targetSessionId, (prev) =>
              prev.map((msg) =>
                msg.id === targetId && msg.content === ""
                  ? {
                      ...msg,
                      content: `${event.data.message}`,
                      ...phaseFlags("error"),
                      additional_kwargs: {
                        ...state.messageMetadata,
                        ...(msg.additional_kwargs || {}),
                        isError: true,
                        created_at:
                          event.data.created_at ||
                          msg.additional_kwargs?.created_at ||
                          new Date().toISOString(),
                      },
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
            state.messageMetadata = {};
            return;
          }

          case "on_custom_event": {
            const targetId = state.currentMessageId;
            if (event.data.type === "subagent_start") {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === targetId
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
                  msg.id === targetId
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

            return;
          }

          case "on_tool_start": {
            if (!state.currentMessageId) {
              ensureStreamingMessage(
                targetSessionId,
                { ...phaseFlags("tool_running") },
                event.data.created_at
              );
            }

            const targetId = state.currentMessageId;
            retireTransientPlaceholders(targetSessionId, targetId);
            if (event.data.name && targetId) {
              addToolCall(targetSessionId, targetId, {
                id: event.data.id,
                name: event.data.name,
                args: event.data.input ?? {},
              });
            } else if (targetId) {
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === targetId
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
          }

          case "on_tool_end": {
            const toolCallId = event.data.tool_call_id;
            state.pendingToolCalls.delete(toolCallId);

            if (event.data?.output) {
              const toolMsg: Message = {
                id: crypto.randomUUID(),
                type: "tool",
                content: event.data.output,
                tool_call_id: toolCallId,
                name: event.data?.name,
                additional_kwargs: {
                  ...state.messageMetadata,
                  created_at: event.data.created_at || new Date().toISOString(),
                },
              };
              updateSessionMessages(targetSessionId, (prev) => [...prev, toolMsg]);
            }

            const prevMessageId = state.currentMessageId;
            updateSessionMessages(targetSessionId, (prev) =>
              prev.map((msg) =>
                (prevMessageId && msg.id === prevMessageId) ||
                msg.tool_calls?.some((tc) => tc.id === toolCallId)
                  ? {
                      ...msg,
                      ...phaseFlags("done"),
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

            state.currentMessageId = null;
            state.currentMessageHasTools = false;
            const nextMessageId = ensureStreamingMessage(
              targetSessionId,
              { ...phaseFlags("thinking") },
              event.data.created_at
            );
            retireTransientPlaceholders(targetSessionId, nextMessageId);
            return;
          }

          case "on_chat_model_stream": {
            const chunkData = event.data?.chunk;
            const chunk = chunkData?.content || "";

            const targetId = state.currentMessageId;
            if (!targetId && chunk) {
              // Reconnect mid-stream: re-attach to the last streaming AI message
              // instead of creating a duplicate orphan.
              const messages = getSessionMessages(targetSessionId);
              const lastAi = [...messages].reverse().find((m) => m.type === "ai");
              if (lastAi?.isStreaming) {
                state.currentMessageId = lastAi.id;
                retireTransientPlaceholders(targetSessionId, lastAi.id);
                updateSessionMessages(targetSessionId, (prev) =>
                  prev.map((msg) =>
                    msg.id === lastAi.id
                      ? { ...msg, content: msg.content + chunk, ...phaseFlags("streaming") }
                      : msg
                  )
                );
              } else {
                const nextMessageId = ensureStreamingMessage(
                  targetSessionId,
                  { content: chunk, ...phaseFlags("streaming") },
                  event.data.created_at
                );
                retireTransientPlaceholders(targetSessionId, nextMessageId);
              }
            } else if (targetId) {
              retireTransientPlaceholders(targetSessionId, targetId);
              updateSessionMessages(targetSessionId, (prev) =>
                prev.map((msg) =>
                  msg.id === targetId
                    ? { ...msg, content: msg.content + chunk, ...phaseFlags("streaming") }
                    : msg
                )
              );
            }

            return;
          }

          case "on_analyst_meta": {
            const meta = event.data?.additional_kwargs || {};
            const selectedModel = event.data?.selected_model ?? meta.selected_model ?? null;
            const routingCategory = event.data?.routing_category ?? meta.routing_category ?? null;
            const routingReasoning = event.data?.routing_reasoning ?? meta.routing_reasoning ?? null;
            const targetId = state.currentMessageId;
            updateSessionMessages(targetSessionId, (prev) =>
              prev.map((msg) =>
                msg.id === targetId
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
      ensureStreamingMessage,
      finalizeStream,
      getSessionMessages,
      getSessionState,
      retireTransientPlaceholders,
      setSessionStreaming,
      updateSessionMessages,
    ]
  );

  useEffect(() => subscribe(handleSSEMessage), [subscribe, handleSSEMessage]);

  const streamResponse = useCallback(
    async (
      query: string,
      existingPlaceholderId?: string,
      targetSessionId?: string,
      options?: { messageMetadata?: Record<string, any> }
    ) => {
      const sessionId = targetSessionId || getCurrentSessionId();
      if (!sessionId) return;

      if (isSessionStreaming(sessionId)) {
        cancelStream(sessionId);
      }

      const state = getSessionState(sessionId);
      state.pendingToolCalls.clear();
      state.messageMetadata = { ...(options?.messageMetadata || {}) };
      setSessionStreaming(sessionId, true);

      // Show a thinking placeholder immediately so there's no dead time
      // before the first SSE event arrives.
      if (existingPlaceholderId) {
        state.currentMessageId = existingPlaceholderId;
        if (options?.messageMetadata) {
          updateSessionMessages(sessionId, (prev) =>
            prev.map((msg) =>
              msg.id === existingPlaceholderId
                ? {
                    ...msg,
                    additional_kwargs: {
                      ...msg.additional_kwargs,
                      ...options.messageMetadata,
                    },
                  }
                : msg
            )
          );
        }
      } else {
        const createdAt = new Date().toISOString();
        const initialMsg = createBaseMessage(
          {
            additional_kwargs: {
              created_at: createdAt,
              ...options?.messageMetadata,
            },
          },
          createdAt
        );
        updateSessionMessages(sessionId, (prev) => [...prev, initialMsg]);
        state.currentMessageId = initialMsg.id;
      }

      // Fire-and-forget POST — the backend runs the agent as a background task
      // and delivers all events via the SSE global bus.
      try {
        const token = localStorage.getItem("access_token");
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/agent/stream?session_id=${sessionId}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              query,
              provider: selectedProvider || undefined,
            }),
          }
        );

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (error: any) {
        console.error("Failed to start stream:", error);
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
    },
    [
      cancelStream,
      createBaseMessage,
      getCurrentSessionId,
      getSessionState,
      isSessionStreaming,
      setSessionStreaming,
      selectedProvider,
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
