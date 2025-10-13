import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import api from "../../axios/Axios";
import Popup from "../../components/Popup";
import { useAuth } from "../../hooks/useAuth";
import { useStreaming } from "../../hooks/useStreaming";
import type { Message } from "../../types/Message";
import type { SessionInfo } from "../../types/SessionInfo";
import type { UploadedFile } from "../../types/UploadedFile";
import ChatArea from "./ChatArea/ChatArea";
import InputBar from "./ChatArea/InputBar";
import Leftbar from "./Leftbar/Leftbar";
import { useSSE } from "../../hooks/useSSE";

export default function Session() {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isConnected } = useSSE();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  // Core session state
  const [messages, setMessages] = useState<Message[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);

  // UI state
  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);
  const [onContinueDuplicate, setOnContinueDuplicate] = useState<
    (() => void) | null
  >(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showToolCalls, setShowToolCalls] = useState<boolean>(() => {
    const saved = localStorage.getItem("showToolCalls");
    return saved ? JSON.parse(saved) : false;
  });

  // Refs to track state
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  const initialMessageProcessedRef = useRef(false);
  const pendingStreamRef = useRef<{
    sessionId: string;
    message: string;
  } | null>(null);

  const invalidateFileQueries = useCallback(() => {
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === sessionId;
        return sessionMatch && ["files", "tempFiles"].includes(rootKey);
      },
    });
  }, [queryClient, sessionId]);

  const { streamResponse, isStreaming, cancelStream } = useStreaming({
    setMessages,
    onComplete: invalidateFileQueries,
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

    const { sessionId: sid, message } = pendingStreamRef.current;
    pendingStreamRef.current = null;

    const executeStream = async () => {
      try {
        triggerAutoName(sid, message);
        await streamResponse(sid, message, true);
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

  // Persist showToolCalls preference
  useEffect(() => {
    localStorage.setItem("showToolCalls", JSON.stringify(showToolCalls));
  }, [showToolCalls]);

  // Reset state when authentication changes
  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      setUploadedFiles([]);
      setIsSessionReady(false);
      setIsCreatingSession(false);
      setDuplicatePopup(null);
      setOnContinueDuplicate(null);
      setIsUploading(false);
      currentSessionIdRef.current = undefined;
      initialMessageProcessedRef.current = false;
      pendingStreamRef.current = null;
    }
  }, [isAuthenticated]);

  // Handle session initialization - runs once per session change
  useEffect(() => {
    if (!isAuthenticated) return;

    // Get initial message once at mount
    const initialMessage = (location.state as any)?.initialMessage;

    const initSession = async () => {
      // Session changed - reset state
      if (currentSessionIdRef.current !== sessionId) {
        setMessages([]);
        setUploadedFiles([]);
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

          setMessages([humanMessage]);
          setIsSessionReady(true);

          // Queue the stream to wait for SSE connection
          if (!isConnected) {
            pendingStreamRef.current = { sessionId, message: initialMessage };
          } else {
            // SSE already connected, stream immediately
            try {
              triggerAutoName(sessionId, initialMessage);
              await streamResponse(sessionId, initialMessage);
              queryClient.invalidateQueries({ queryKey: ["sessions"] });
            } catch (streamError) {
              console.error("Stream error:", streamError);
            }
          }

          // Clear navigation state
          window.history.replaceState({}, document.title);
        } else if (!initialMessage || initialMessageProcessedRef.current) {
          // Load existing messages (no initial message or already processed)
          const res = await api.get<{ messages: Message[] }>(
            "/agent/messages",
            {
              params: { session_id: sessionId },
            }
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
    // Only depend on sessionId and isAuthenticated - stable values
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
        await streamResponse(sessionId, text);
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

  const handleFilesUploaded = useCallback(() => {
    invalidateFileQueries();
  }, [invalidateFileQueries]);

  const handleDuplicateConfirm = useCallback(
    (message: string, onContinue: () => void) => {
      setDuplicatePopup(message);
      setOnContinueDuplicate(() => onContinue);
    },
    []
  );

  const handleContinueUpload = useCallback(() => {
    if (onContinueDuplicate) onContinueDuplicate();
    setDuplicatePopup(null);
    setOnContinueDuplicate(null);
  }, [onContinueDuplicate]);

  const isLoading = isCreatingSession || !isSessionReady;

  return (
    <div className="flex h-screen w-screen overflow-hidden relative">
      <Leftbar />
      <div className="flex flex-col flex-1 overflow-hidden transition-all duration-300">
        <ChatArea
          showToolCalls={showToolCalls}
          messages={messages}
          setMessages={setMessages}
          isStreaming={isStreaming}
          isUploading={isUploading}
          isLoading={isLoading}
          setUploadedFiles={setUploadedFiles}
          onFilesUploaded={handleFilesUploaded}
          existingFilenames={uploadedFiles.map((f) => f.name)}
          handleDuplicateConfirm={handleDuplicateConfirm}
          setIsUploading={setIsUploading}
          createNewSession={createNewSession}
        />

        <div
          className={`w-full sticky bottom-0 z-20 bg-white border-t border-gray-200 ${!isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
            }`}
        >
          <InputBar
            showToolCalls={showToolCalls}
            setShowToolCalls={setShowToolCalls}
            uploadedFiles={uploadedFiles}
            isUploading={isUploading}
            isStreaming={isStreaming}
            isLoading={isLoading}
            onSend={handleSendMessage}
            createNewSession={createNewSession}
            cancelStream={cancelStream}
          />
        </div>
      </div>

      {duplicatePopup && (
        <Popup
          message={duplicatePopup}
          onConfirm={handleContinueUpload}
          onCancel={() => setDuplicatePopup(null)}
        />
      )}
    </div>
  );
}
