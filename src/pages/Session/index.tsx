import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import api from "../../axios/Axios";
import Popup from "../../components/Popup";
import TopBar from "../../components/TopBar";
import { useAuth } from "../../hooks/useAuth";
import { useStreaming } from "../../hooks/useStreaming";
import type { Message } from "../../types/Message";
import type { SessionInfo } from "../../types/SessionInfo";
import type { UploadedFile } from "../../types/UploadedFile";
import ChatArea from "./ChatArea/ChatArea";
import InputBar from "./ChatArea/InputBar";
import Leftbar from "./Leftbar/Leftbar";
import MapPanel from "./Rightbar/MapPanel";
import Rightbar from "./Rightbar/Rightbar";
import UploadModal from "./Rightbar/Upload/Upload";

export default function Session() {
  const { id: sessionId } = useParams<{ id: string }>();

  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Get initial message from navigation state
  const initialMessage: string | undefined = (location.state as any)
    ?.initialMessage;

  // Core session state
  const [messages, setMessages] = useState<Message[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);

  // UI state
  const [fileRefreshTrigger, setFileRefreshTrigger] = useState<number>(0);
  const [filePanelCollapsed, setFilePanelCollapsed] = useState<boolean>(true);
  const [isMapPanelVisible, setMapPanelVisible] = useState<boolean>(false);
  const [isTablePanelVisible, setTablePanelVisible] = useState<boolean>(false);
  const [uploadPanelCollapsed, setUploadPanelCollapsed] =
    useState<boolean>(true);
  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);
  const [onContinueDuplicate, setOnContinueDuplicate] = useState<
    (() => void) | null
  >(null);
  const [isUploading, setIsUploading] = useState(false);
  const [hideToolCalls, setHideToolCalls] = useState<boolean>(() => {
    const saved = localStorage.getItem("hideToolCalls");
    return saved ? JSON.parse(saved) : false;
  });
  const [sendingInitialMessage, setSendingInitialMessage] = useState(false);
  const queryClient = useQueryClient();
  const currentSessionIdRef = useRef<string | undefined>(sessionId);

  const { streamResponse, isStreaming, cancelStream } = useStreaming({
    setMessages,
    onComplete: () => setFileRefreshTrigger((prev) => prev + 1),
  });

  // When session changes, kill any old stream
  useEffect(() => {
    cancelStream();
  }, [sessionId, cancelStream]);

  useEffect(() => {
    localStorage.setItem("hideToolCalls", JSON.stringify(hideToolCalls));
  }, [hideToolCalls]);

  // Reset everything when authentication changes
  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      setUploadedFiles([]);
      setIsSessionReady(false);
      setIsCreatingSession(false);
      setFileRefreshTrigger(0);
      setFilePanelCollapsed(true);
      setMapPanelVisible(false);
      setTablePanelVisible(false);
      setUploadPanelCollapsed(true);
      setDuplicatePopup(null);
      setOnContinueDuplicate(null);
      setIsUploading(false);
      currentSessionIdRef.current = undefined;
    }
  }, [isAuthenticated]);

  // Handle session initialization
  useEffect(() => {
    if (!isAuthenticated) return;

    const initSession = async () => {
      // Session changed - reset state
      if (currentSessionIdRef.current !== sessionId) {
        setMessages([]);
        setUploadedFiles([]);
        setIsSessionReady(false);
        setIsCreatingSession(false);
        currentSessionIdRef.current = sessionId;
      }

      // No session - ready for new session creation
      if (!sessionId) {
        setIsSessionReady(true);
        return;
      }

      try {
        // Handle initial message flow
        if (initialMessage) {
          const humanMessage: Message = {
            id: crypto.randomUUID(),
            content: initialMessage,
            additional_kwargs: { created_at: new Date().toISOString() },
            type: "human",
          };

          setMessages([humanMessage]);
          setIsSessionReady(true);

          try {
            triggerAutoName(sessionId, initialMessage);

            await streamResponse(sessionId, initialMessage);

            queryClient.invalidateQueries({ queryKey: ["sessions"] });
          } catch (streamError) {
            console.error("Stream error:", streamError);
          }

          // Clear navigation state
          window.history.replaceState({}, document.title);
        } else {
          // Load existing messages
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
  }, [sessionId, isAuthenticated, initialMessage]);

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
        setSendingInitialMessage(true);
        await streamResponse(sessionId, text);

        queryClient.invalidateQueries({ queryKey: ["sessions"] });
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
    setFileRefreshTrigger((prev) => prev + 1);
  }, []);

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
    <div className="app-container flex h-screen overflow-hidden relative">
      <Leftbar />

      <div
        className={`main-panel relative flex flex-col flex-1 transition-all duration-300 ${filePanelCollapsed ? "" : "pr-72"
          } ${uploadPanelCollapsed ? "" : "pr-88"}`}
      >
        <TopBar />

        <ChatArea
          hideToolCalls={hideToolCalls}
          sessionId={sessionId}
          messages={messages}
          sendingInitialMessage={sendingInitialMessage}
          onInitialMessageHandled={() => setSendingInitialMessage(false)}
          isFilePanelCollapsed={filePanelCollapsed}
          isStreaming={isStreaming}
        />

        <div
          className={`sticky bottom-0 z-20 bg-white border-t border-gray-200 ${!isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
            }`}
        >
          <InputBar
            hideToolCalls={hideToolCalls}
            setHideToolCalls={setHideToolCalls}
            setUploadPanelCollapsed={setUploadPanelCollapsed}
            uploadedFiles={uploadedFiles}
            isUploading={isUploading}
            isStreaming={isStreaming}
            isLoading={isLoading}
            onSend={handleSendMessage}
            sessionId={sessionId}
            createNewSession={createNewSession}
            cancelStream={cancelStream}
          />
        </div>
      </div>

      {isAuthenticated && sessionId && (
        <Rightbar
          sessionId={sessionId}
          fileRefreshTrigger={fileRefreshTrigger}
          filePanelCollapsed={filePanelCollapsed}
          setFilePanelCollapsed={setFilePanelCollapsed}
          setUploadedFiles={setUploadedFiles}
          setMapPanelVisible={setMapPanelVisible}
          setTablePanelVisible={setTablePanelVisible}
          isTablePanelVisible={isTablePanelVisible}
          uploadPanelCollapsed={uploadPanelCollapsed}
          setUploadPanelCollapsed={setUploadPanelCollapsed}
        />
      )}

      {isMapPanelVisible && <MapPanel sessionId={sessionId} />}

      {!uploadPanelCollapsed && (
        <UploadModal
          sessionId={sessionId}
          onFilesUploaded={handleFilesUploaded}
          onClose={() => setUploadPanelCollapsed(true)}
          existingFilenames={uploadedFiles.map((f) => f.name)}
          onDuplicateDetected={handleDuplicateConfirm}
          setIsUploading={setIsUploading}
        />
      )}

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
