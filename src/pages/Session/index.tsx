import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import api from "../../axios/Axios";
import { useAuth } from "../../hooks/useAuth";
import { useSSE } from "../../hooks/useSSE";
import { useStreaming } from "../../hooks/useStreaming";
import type { Message } from "../../types/Message";
import type { SessionInfo } from "../../types/SessionInfo";
import ChatArea from "./ChatArea/ChatArea";
import Leftbar from "./Leftbar/Leftbar";

export default function Session() {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isConnected } = useSSE();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  
  // Core session state
  const [messages, setMessages] = useState<Message[]>([]);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);

  // Refs to track state
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  const initialMessageProcessedRef = useRef(false);
  const pendingStreamRef = useRef<{
    sessionId: string;
    message: string;
    placeholderMessageId: string;
  } | null>(null);

  const { streamResponse, isStreaming, cancelStream } = useStreaming({
    setMessages,
    onComplete: () => {
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey as Array<string>;
          const rootKey = key[0];
          const sessionMatch = key[1] === sessionId;
          return sessionMatch && ["files", "tempFiles"].includes(rootKey);
        },
      });
    },
  });

  // Trigger auto-naming for new sessions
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

  // Execute pending stream when SSE connects
  useEffect(() => {
    if (!isConnected || !pendingStreamRef.current) return;

    const { sessionId: sid, message, placeholderMessageId } = pendingStreamRef.current;
    pendingStreamRef.current = null;

    const executeStream = async () => {
      try {
        triggerAutoName(sid, message);
        await streamResponse(sid, message, placeholderMessageId);
        queryClient.invalidateQueries({ queryKey: ["sessions"] });
      } catch (error) {
        console.error("Pending stream error:", error);
      }
    };

    executeStream();
  }, [isConnected, streamResponse, triggerAutoName, queryClient]);

  // Cancel stream when session changes
  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      cancelStream();
    }
  }, [sessionId, cancelStream]);

  // Reset state when authentication changes
  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      setIsSessionReady(false);
      setIsCreatingSession(false);
      currentSessionIdRef.current = undefined;
      initialMessageProcessedRef.current = false;
      pendingStreamRef.current = null;
    }
  }, [isAuthenticated]);

  // Handle session initialization - runs once per session change
  useEffect(() => {
    if (!isAuthenticated) return;

    const initialMessage = (location.state as any)?.initialMessage;

    const initSession = async () => {
      // Session changed - reset state
      if (currentSessionIdRef.current !== sessionId) {
        setMessages([]);
        setIsSessionReady(false);
        setIsCreatingSession(false);
        currentSessionIdRef.current = sessionId;
        initialMessageProcessedRef.current = false;
        pendingStreamRef.current = null;
      }

      // No session - ready for new session creation
      if (!sessionId) {
        setIsSessionReady(true);
        return;
      }

      try {
        // Handle initial message flow (new session just created)
        if (initialMessage && !initialMessageProcessedRef.current) {
          initialMessageProcessedRef.current = true;

          const humanMessage: Message = {
            id: crypto.randomUUID(),
            content: initialMessage,
            additional_kwargs: { created_at: new Date().toISOString() },
            type: "human",
          };

          const placeholderMessageId = crypto.randomUUID();
          const placeholderMessage: Message = {
            id: placeholderMessageId,
            content: "",
            type: "ai",
            isStreaming: true,
            isAnalyzing: false,
            additional_kwargs: { created_at: new Date().toISOString() },
          };

          setMessages([humanMessage, placeholderMessage]);
          setIsSessionReady(true);

          if (!isConnected) {
            pendingStreamRef.current = { 
              sessionId, 
              message: initialMessage,
              placeholderMessageId 
            };
          } else {
            try {
              triggerAutoName(sessionId, initialMessage);
              await streamResponse(sessionId, initialMessage, placeholderMessageId);
              queryClient.invalidateQueries({ queryKey: ["sessions"] });
            } catch (streamError) {
              console.error("Stream error:", streamError);
            }
          }

          window.history.replaceState({}, document.title);
        } else if (!initialMessage || initialMessageProcessedRef.current) {
          const res = await api.get<{ messages: Message[] }>(
            "/agent/messages",
            { params: { session_id: sessionId } }
          );

          setMessages(res.data.messages || []);
          setIsSessionReady(true);
        }
      } catch (error) {
        console.error("Session initialization error:", error);
        setIsSessionReady(true);
      }
    };

    initSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, isAuthenticated]);

  // Create new session and navigate
  const createNewSession = useCallback(
    async (text: string) => {
      if (isCreatingSession) return;

      setIsCreatingSession(true);

      try {
        const res = await api.post("/session");
        const newSession = res.data;

        queryClient.setQueryData<SessionInfo[]>(["sessions"], (old) =>
          old ? [newSession, ...old] : [newSession]
        );

        navigate(`/session/${newSession.session_id}`, {
          state: { initialMessage: text },
          replace: true,
        });
      } catch (error) {
        console.error("Failed to create session:", error);
        setIsCreatingSession(false);
      }
    },
    [navigate, isCreatingSession, queryClient]
  );

  // Send message handler
  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isStreaming || isCreatingSession || !isSessionReady)
        return;

      try {
        // Create new session if none exists
        if (!sessionId) {
          await createNewSession(text);
          return;
        }

        // Add human message
        const humanMessage: Message = {
          id: crypto.randomUUID(),
          content: text,
          additional_kwargs: { created_at: new Date().toISOString() },
          type: "human",
        };

        setMessages((prev) => [...prev, humanMessage]);
        await streamResponse(sessionId, text, undefined);
      } catch (error) {
        console.error("Send message error:", error);
      }
    },
    [
      sessionId,
      isStreaming,
      isCreatingSession,
      isSessionReady,
      streamResponse,
      createNewSession,
    ]
  );

  const isLoading = isCreatingSession || !isSessionReady;

  return (
    <div className="flex h-screen w-screen overflow-hidden relative">
      <Leftbar />
      <ChatArea
        messages={messages}
        setMessages={setMessages}
        isStreaming={isStreaming}
        isLoading={isLoading}
        createNewSession={createNewSession}
        cancelStream={cancelStream}
        handleSendMessage={handleSendMessage}
      />
    </div>
  );
}