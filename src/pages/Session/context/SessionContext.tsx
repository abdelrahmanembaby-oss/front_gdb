import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from "react";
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

interface SessionControlsContextType {
  sessionId: string | undefined;
  isSessionReady: boolean;
  isStreaming: boolean;
  showToolCalls: boolean;
  setShowToolCalls: React.Dispatch<React.SetStateAction<boolean>>;
  handleSendMessage: (text: string) => Promise<void>;
  cancelStream: () => void;
  triggerAutoName: (sid: string, prompt: string) => Promise<void>;
  isLoading: boolean;
}

interface SessionChatContextType {
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  forceScrollToken: number;
}

const SessionControlsContext = createContext<SessionControlsContextType | undefined>(undefined);
const SessionChatContext = createContext<SessionChatContextType | undefined>(undefined);

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const dispatch = useDispatch();

  const [messages, setMessages] = useState<Message[]>([]);
  const [showToolCalls, setShowToolCalls] = useState<boolean>(() => {
    const saved = localStorage.getItem("showToolCalls");
    return saved ? JSON.parse(saved) : false;
  });
  const [forceScrollToken, setForceScrollToken] = useState(0);
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  const messagesRef = useRef<Message[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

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

  // Handle session change cleanup
  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      setMessages([]);
      currentSessionIdRef.current = sessionId;
      dispatch(setIsExpanded(false));
      dispatch(clearLayers());
    }
  }, [sessionId, dispatch]);

  // Sync initialMessages to local state after session-change cleanup has run
  useEffect(() => {
    if (isFetched && initialMessages) {
      setMessages(initialMessages);
    }
  }, [isFetched, initialMessages, sessionId]);

  const onStreamComplete = useCallback(() => {
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === sessionId;
        return sessionMatch && ["allFiles", "thematicMaps"].includes(rootKey);
      },
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
  }, [sessionId, queryClient]);

  const { streamResponse, isStreaming, cancelStream } = useStreaming({
    setMessages,
    onComplete: onStreamComplete,
  });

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
        const isFirstMessage = messagesRef.current.length === 0;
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

        await streamResponse(text, undefined);
      } catch (error) {
        console.error("Send message error:", error);
      }
    },
    [sessionId, isStreaming, currentSession, streamResponse, triggerAutoName]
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
  }), [messages, forceScrollToken]);

  return (
    <SessionControlsContext.Provider value={controlsValue}>
      <SessionChatContext.Provider value={chatValue}>
        {children}
      </SessionChatContext.Provider>
    </SessionControlsContext.Provider>
  );
};

export const useSessionControls = () => {
  const context = useContext(SessionControlsContext);
  if (context === undefined) {
    throw new Error("useSessionControls must be used within a SessionProvider");
  }
  return context;
};

export const useSessionChat = () => {
  const context = useContext(SessionChatContext);
  if (context === undefined) {
    throw new Error("useSessionChat must be used within a SessionProvider");
  }
  return context;
};
