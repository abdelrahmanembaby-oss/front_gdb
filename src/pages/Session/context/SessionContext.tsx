import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import api from "@/axios/Axios";
import { useAuth } from "@/hooks/useAuth";
import { useStreaming } from "@/hooks/useStreaming";
import type { Message } from "@/types/chat.types";
import type { SessionInfo } from "@/types/session.types";
import { clearLayers, setIsExpanded } from "@/redux/slices/mapSlice";

interface SessionContextType {
  sessionId: string | undefined;
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  isSessionReady: boolean;
  isStreaming: boolean;
  showToolCalls: boolean;
  setShowToolCalls: React.Dispatch<React.SetStateAction<boolean>>;
  forceScrollToken: number;
  handleSendMessage: (text: string) => Promise<void>;
  cancelStream: () => void;
  triggerAutoName: (sid: string, prompt: string) => Promise<void>;
  isLoading: boolean;
}

const SessionContext = createContext<SessionContextType | undefined>(undefined);

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<Message[]>([]);
  const [showToolCalls, setShowToolCalls] = useState<boolean>(() => {
    const saved = localStorage.getItem("showToolCalls");
    return saved ? JSON.parse(saved) : false;
  });
  const [forceScrollToken, setForceScrollToken] = useState(0);
  const currentSessionIdRef = useRef<string | undefined>(sessionId);

  // Sync showToolCalls to localStorage
  useEffect(() => {
    localStorage.setItem("showToolCalls", JSON.stringify(showToolCalls));
  }, [showToolCalls]);

  // React Query for initial messages
  const { data: initialMessages, isLoading: isQueryLoading, isFetched } = useQuery({
    queryKey: ["agent-messages", sessionId],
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
    queryKey: ["sessions"],
    queryFn: async () => {
      const res = await api.get<SessionInfo[]>("/session");
      return res.data;
    },
    enabled: isAuthenticated,
  });

  const currentSession = sessions?.find(s => s.session_id === sessionId);

  // Sync initialMessages to local state
  useEffect(() => {
    if (isFetched && initialMessages) {
      setMessages(initialMessages);
    }
  }, [isFetched, initialMessages, sessionId]);

  // Handle session change cleanup
  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      setMessages([]);
      currentSessionIdRef.current = sessionId;
      dispatch(setIsExpanded(false));
      dispatch(clearLayers());
    }
  }, [sessionId, dispatch]);

  const onStreamComplete = useCallback(() => {
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === sessionId;
        return sessionMatch && ["allFiles", "thematicMaps"].includes(rootKey);
      },
    });
    queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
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
        queryClient.setQueryData<SessionInfo[]>(["sessions"], (old) =>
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
        const isFirstMessage = messages.length === 0;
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
    [sessionId, isStreaming, messages.length, currentSession, streamResponse, triggerAutoName]
  );

  const value = {
    sessionId,
    messages,
    setMessages,
    isSessionReady: isFetched || !sessionId,
    isStreaming,
    showToolCalls,
    setShowToolCalls,
    forceScrollToken,
    handleSendMessage,
    cancelStream,
    triggerAutoName,
    isLoading: isQueryLoading && !!sessionId,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
};

export const useSession = () => {
  const context = useContext(SessionContext);
  if (context === undefined) {
    throw new Error("useSession must be used within a SessionProvider");
  }
  return context;
};
