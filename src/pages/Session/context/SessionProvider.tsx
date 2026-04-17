import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import api from "@/axios/Axios";
import { useAuth } from "@/hooks/useAuth";
import { useStreaming } from "@/hooks/useStreaming";
import type { Message } from "@/types/chat.types";
import type { SessionInfo } from "@/types/session.types";
import { clearLayers, setIsExpanded } from "@/redux/slices/mapSlice";
import { queryKeys } from "@/utils/queryKeys";
import { 
  SessionControlsContext, 
  SessionChatContext, 
  type SessionControlsContextType, 
  type SessionChatContextType 
} from "./SessionContext";

const SESSION_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHED_SESSIONS = 5;

type SessionCacheMeta = {
  lastTouchedAt: number;
};

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const dispatch = useDispatch();

  const [messagesBySession, setMessagesBySession] = useState<Record<string, Message[]>>({});
  const [showToolCalls, setShowToolCalls] = useState<boolean>(() => {
    const saved = localStorage.getItem("showToolCalls");
    return saved ? JSON.parse(saved) : false;
  });
  const [forceScrollToken, setForceScrollToken] = useState(0);
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  const messagesBySessionRef = useRef<Record<string, Message[]>>(messagesBySession);
  const sessionMetaRef = useRef<Record<string, SessionCacheMeta>>({});

  useEffect(() => {
    messagesBySessionRef.current = messagesBySession;
  }, [messagesBySession]);

  const touchSession = useCallback((targetSessionId: string) => {
    sessionMetaRef.current[targetSessionId] = {
      lastTouchedAt: Date.now(),
    };
  }, []);

  const updateSessionMessages = useCallback(
    (targetSessionId: string, updater: React.SetStateAction<Message[]>) => {
      touchSession(targetSessionId);
      setMessagesBySession((prev) => {
        const currentMessages = prev[targetSessionId] || [];
        const nextMessages =
          typeof updater === "function"
            ? (updater as (prevState: Message[]) => Message[])(currentMessages)
            : updater;

        if (nextMessages === currentMessages) return prev;
        return { ...prev, [targetSessionId]: nextMessages };
      });
    },
    [touchSession]
  );

  const setMessages = useCallback<React.Dispatch<React.SetStateAction<Message[]>>>(
    (updater) => {
      if (!sessionId) return;
      updateSessionMessages(sessionId, updater);
    },
    [sessionId, updateSessionMessages]
  );

  const messages = useMemo(
    () => (sessionId ? messagesBySession[sessionId] || [] : []),
    [messagesBySession, sessionId]
  );

  // Sync showToolCalls to localStorage
  useEffect(() => {
    localStorage.setItem("showToolCalls", JSON.stringify(showToolCalls));
  }, [showToolCalls]);

  // React Query for initial messages
  const { data: initialMessages, isLoading: isQueryLoading, isFetched } = useQuery({
    queryKey: queryKeys.agentMessages(sessionId!),
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get<{ messages: Message[] }>("/agent/messages", {
        params: { session_id: sessionId },
      });
      return res.data.messages || [];
    },
    enabled: isAuthenticated && !!sessionId,
    staleTime: 0, // Always fetch fresh messages when sessionId changes
  });

  // Query for current session metadata (to check name)
  const { data: sessions } = useQuery<SessionInfo[]>({
    queryKey: queryKeys.sessions(),
    queryFn: async () => {
      const res = await api.get<SessionInfo[]>("/session");
      return res.data;
    },
    enabled: isAuthenticated,
  });

  const currentSession = sessions?.find(s => s.session_id === sessionId);

  const onStreamComplete = useCallback((targetSessionId: string) => {
    touchSession(targetSessionId);
    queryClient.invalidateQueries({
      queryKey: queryKeys.agentMessages(targetSessionId),
    });
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === targetSessionId;
        return sessionMatch && ["allFiles", "thematicMaps"].includes(rootKey);
      },
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
  }, [queryClient, touchSession]);

  const getCurrentSessionId = useCallback(() => sessionId, [sessionId]);
  const getSessionMessages = useCallback(
    (targetSessionId: string) => messagesBySessionRef.current[targetSessionId] || [],
    []
  );
  const {
    streamResponse,
    isStreaming,
    cancelStream,
    isSessionStreaming,
    clearSessionState,
  } = useStreaming({
    updateSessionMessages,
    getSessionMessages,
    getCurrentSessionId,
    onComplete: onStreamComplete,
  });

  const evictInactiveSessions = useCallback(() => {
    const now = Date.now();
    const currentVisibleSessionId = currentSessionIdRef.current;
    const knownSessionIds = Object.keys(messagesBySessionRef.current);

    const evictableSessionIds = knownSessionIds
      .filter((targetSessionId) => {
        if (!targetSessionId) return false;
        if (targetSessionId === currentVisibleSessionId) return false;
        if (isSessionStreaming(targetSessionId)) return false;
        return true;
      })
      .sort((left, right) => {
        const leftTouchedAt = sessionMetaRef.current[left]?.lastTouchedAt ?? 0;
        const rightTouchedAt = sessionMetaRef.current[right]?.lastTouchedAt ?? 0;
        return leftTouchedAt - rightTouchedAt;
      });

    const staleSessionIds = evictableSessionIds.filter((targetSessionId) => {
      const lastTouchedAt = sessionMetaRef.current[targetSessionId]?.lastTouchedAt ?? 0;
      return now - lastTouchedAt > SESSION_CACHE_TTL_MS;
    });

    const overflowCount = Math.max(0, knownSessionIds.length - MAX_CACHED_SESSIONS);
    const sessionsToEvict = [...staleSessionIds];

    if (overflowCount > sessionsToEvict.length) {
      evictableSessionIds.forEach((targetSessionId) => {
        if (sessionsToEvict.length >= overflowCount) return;
        if (sessionsToEvict.includes(targetSessionId)) return;
        sessionsToEvict.push(targetSessionId);
      });
    }

    if (sessionsToEvict.length === 0) return;

    setMessagesBySession((prev) => {
      const next = { ...prev };
      sessionsToEvict.forEach((targetSessionId) => {
        delete next[targetSessionId];
      });
      return next;
    });

    sessionsToEvict.forEach((targetSessionId) => {
      delete sessionMetaRef.current[targetSessionId];
      clearSessionState(targetSessionId);
    });
  }, [clearSessionState, isSessionStreaming]);

  useEffect(() => {
    evictInactiveSessions();
  }, [evictInactiveSessions, messagesBySession, sessionId]);

  // Handle session change cleanup
  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      currentSessionIdRef.current = sessionId;
      if (sessionId) touchSession(sessionId);
      // dispatch(setIsExpanded(false)); // Removed: Don't force-close the map on session switch
      dispatch(clearLayers());
    }
    evictInactiveSessions();
  }, [sessionId, dispatch, touchSession, evictInactiveSessions]);

  // Sync initialMessages to local state after session-change cleanup has run
  useEffect(() => {
    if (isFetched && initialMessages && sessionId) {
      if (isSessionStreaming(sessionId)) return;
      touchSession(sessionId);

      setMessagesBySession((prev) => {
        const existingMessages = prev[sessionId];

        if (existingMessages && existingMessages.length > initialMessages.length) {
          return prev;
        }

        // Don't replace if the most recent local AI message isn't in the server
        // response yet — this means the server hasn't committed it (race condition
        // between DB write and React Query refetch). Keeping local state prevents
        // the streamed response from disappearing until the next natural refetch.
        if (existingMessages?.length) {
          const lastMsg = existingMessages[existingMessages.length - 1];
          if (
            lastMsg.type === "ai" &&
            !initialMessages.some((m) => m.id === lastMsg.id)
          ) {
            return prev;
          }
        }

        return { ...prev, [sessionId]: initialMessages };
      });
    }
  }, [isFetched, initialMessages, sessionId, isSessionStreaming, touchSession]);

  const triggerAutoName = useCallback(
    async (sid: string, prompt: string) => {
      try {
        const { data } = await api.post(`/session/${sid}/auto-name`, {
          prompt,
        });
        queryClient.setQueryData<SessionInfo[]>(queryKeys.sessions(), (old) =>
          old
            ? old.map((s) =>
                s.session_id === sid ? { ...s, name: data.name } : s
              )
            : []
        );
      } catch (err) {
        console.error("Auto-name failed:", err);
      }
    },
    [queryClient]
  );

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isStreaming || !sessionId) return;

      try {
        const currentMessages = messagesBySessionRef.current[sessionId] || [];
        const isFirstMessage = currentMessages.length === 0;
        const isDefaultName = !currentSession || currentSession.name === "New Session";

        const humanMessage: Message = {
          id: crypto.randomUUID(),
          type: "human",
          content: text,
          additional_kwargs: { created_at: new Date().toISOString() },
        };

        setMessages((prev) => [...prev, humanMessage]);
        setForceScrollToken((prev) => prev + 1);

        // Only auto-name if it's the first message AND the user hasn't already renamed it
        if (isFirstMessage && isDefaultName) {
          triggerAutoName(sessionId, text);
        }

        await streamResponse(text, undefined, sessionId);
      } catch (error) {
        console.error("Send message error:", error);
      }
    },
    [sessionId, isStreaming, currentSession, setMessages, streamResponse, triggerAutoName]
  );

  const controlsValue = useMemo<SessionControlsContextType>(() => ({
    sessionId,
    isSessionReady: isFetched || !sessionId,
    isStreaming,
    showToolCalls,
    setShowToolCalls,
    handleSendMessage,
    cancelStream,
    triggerAutoName,
    isLoading: isQueryLoading && !!sessionId,
  }), [
    sessionId,
    isFetched,
    isStreaming,
    showToolCalls,
    handleSendMessage,
    cancelStream,
    triggerAutoName,
    isQueryLoading,
  ]);

  const chatValue = useMemo<SessionChatContextType>(() => ({
    messages,
    setMessages,
    forceScrollToken,
  }), [messages, setMessages, forceScrollToken]);

  return (
    <SessionControlsContext.Provider value={controlsValue}>
      <SessionChatContext.Provider value={chatValue}>
        {children}
      </SessionChatContext.Provider>
    </SessionControlsContext.Provider>
  );
};
