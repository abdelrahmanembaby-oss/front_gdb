import { useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import api from "../../../axios/Axios";
import { useAuth } from "../../../hooks/useAuth";
import { useSSE } from "../../../hooks/useSSE";
import { useStreaming } from "../../../hooks/useStreaming";

import Popup from "../../../components/Popup";

import FilePanel from "../Rightbar/FilePanel";
import LLMSelectPanel from "../Rightbar/LLMSelectPanel";
import Rightbar from "../Rightbar/Rightbar";
import ToolsPanel from "../Rightbar/ToolsPanel";
import UploadPanel from "../Rightbar/UploadPanel/UploadPanel";
import ChatSection from "./ChatSection";
import InputBar from "./InputBar";

import MapDrawer from "./MapSection/MapDrawer";
import ToggleMapButton from "./MapSection/ToggleMapButton";

import {
  selectIsExpanded,
  setIsExpanded,
  toggleExpanded,
} from "../../../redux/slices/mapSlice";

import type { Message } from "../../../types/Message";
import type { PanelType } from "../../../types/PanelType";
import type { SessionInfo } from "../../../types/SessionInfo";
import type { UploadedFile } from "../../../types/UploadedFile";

export default function MainPanel() {
  const { id: sessionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const { isConnected } = useSSE();
  const dispatch = useDispatch();
  const isMapExpanded = useSelector(selectIsExpanded);

  // ------------------------
  // Session & Message state
  // ------------------------
  const [messages, setMessages] = useState<Message[]>([]);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);

  const [activePanel, setActivePanel] = useState<PanelType>(null);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);
  const [onContinueDuplicate, setOnContinueDuplicate] = useState<
    (() => void) | null
  >(null);
  const [showToolCalls, setShowToolCalls] = useState<boolean>(() => {
    const saved = localStorage.getItem("showToolCalls");
    return saved ? JSON.parse(saved) : false;
  });

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Map state
  const [mapHeight, setMapHeight] = useState(60);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartHeight, setDragStartHeight] = useState(60);

  // Refs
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

  // Persist showToolCalls
  useEffect(() => {
    localStorage.setItem("showToolCalls", JSON.stringify(showToolCalls));
  }, [showToolCalls]);

  // Reset UI when auth changes
  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      setIsSessionReady(false);
      setIsCreatingSession(false);
      currentSessionIdRef.current = undefined;
      initialMessageProcessedRef.current = false;
      pendingStreamRef.current = null;
      setUploadedFiles([]);
      setIsUploading(false);
      setDuplicatePopup(null);
      setOnContinueDuplicate(null);
      setActivePanel(null);
    }
  }, [isAuthenticated]);

  // ------------------------
  // File upload handling
  // ------------------------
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

  // ------------------------
  // Session initialization & streaming
  // ------------------------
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

    const {
      sessionId: sid,
      message,
      placeholderMessageId,
    } = pendingStreamRef.current;
    pendingStreamRef.current = null;

    const executeStream = async () => {
      try {
        triggerAutoName(sid, message);
        await streamResponse(message, placeholderMessageId);
        queryClient.invalidateQueries({ queryKey: ["sessions"] });
      } catch (error) {
        console.error("Pending stream error:", error);
      }
    };

    executeStream();
  }, [isConnected, streamResponse, triggerAutoName, queryClient]);

  // Cancel stream if session changes
  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      cancelStream();
    }
  }, [sessionId, cancelStream]);

  // ------------------------
  // Handle initial session messages
  // ------------------------
  useEffect(() => {
    if (!isAuthenticated) return;

    const initialMessage = (location.state as any)?.initialMessage;

    const initSession = async () => {
      if (currentSessionIdRef.current !== sessionId) {
        setMessages([]);
        setIsSessionReady(false);
        setIsCreatingSession(false);
        currentSessionIdRef.current = sessionId;
        initialMessageProcessedRef.current = false;
        pendingStreamRef.current = null;
      }

      if (!sessionId) {
        setIsSessionReady(true);
        return;
      }

      try {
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
              placeholderMessageId,
            };
          } else {
            await triggerAutoName(sessionId, initialMessage);
            await streamResponse(initialMessage, placeholderMessageId);
            queryClient.invalidateQueries({ queryKey: ["sessions"] });
          }

          window.history.replaceState({}, document.title);
        } else {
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
  }, [sessionId, isAuthenticated]);

  // ------------------------
  // Message sending
  // ------------------------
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

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isStreaming || isCreatingSession || !isSessionReady)
        return;

      try {
        if (!sessionId) {
          await createNewSession(text);
          return;
        }

        const humanMessage: Message = {
          id: crypto.randomUUID(),
          content: text,
          additional_kwargs: { created_at: new Date().toISOString() },
          type: "human",
        };

        setMessages((prev) => [...prev, humanMessage]);
        await streamResponse(text, undefined);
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

  // ------------------------
  // Map dragging
  // ------------------------
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      setDragStartY(e.clientY);
      setDragStartHeight(mapHeight);

      if (!isMapExpanded) {
        dispatch(setIsExpanded(true));
      }
    },
    [mapHeight, isMapExpanded, dispatch]
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      requestAnimationFrame(() => {
        const containerRect = containerRef.current?.getBoundingClientRect();
        if (!containerRect) return;

        const deltaY = e.clientY - dragStartY;
        const deltaPercent = (deltaY / containerRect.height) * 100;

        let newHeight = dragStartHeight + deltaPercent;
        newHeight = Math.max(10, Math.min(90, newHeight));

        setMapHeight(newHeight);
      });
    },
    [isDragging, dragStartY, dragStartHeight]
  );

  const handleMouseUp = useCallback(() => setIsDragging(false), []);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "ns-resize";
      document.body.style.userSelect = "none";

      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  const togglePanel = (panel: PanelType) => {
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  const toggleMap = () => dispatch(toggleExpanded());
  const currentMapHeight = isMapExpanded ? mapHeight : 0;

  return (
    <>
      <div className="flex flex-col flex-1 overflow-hidden transition-all duration-300">
        <div className="flex w-full h-full overflow-hidden">
          {/* Left main section (map + chat) */}
          <div
            ref={containerRef}
            className="relative w-full flex-1 flex flex-col overflow-hidden h-full"
          >
            {isAuthenticated && sessionId && (
              <>
                <ToggleMapButton
                  isMapExpanded={isMapExpanded}
                  toggleMap={toggleMap}
                />

                <div
                  className="relative"
                  style={{
                    height: `${currentMapHeight}%`,
                    minHeight: isMapExpanded ? "10%" : "0%",
                    transition: isDragging ? "none" : "height 0.2s ease-in-out",
                  }}
                >
                  <MapDrawer isExpanded={isMapExpanded} />

                  {isMapExpanded && (
                    <div
                      className={`z-20 absolute -bottom-2 left-0 right-0 h-2 cursor-ns-resize bg-gray-200 hover:bg-gray-300 transition-colors duration-200 flex items-center justify-center group ${isDragging ? "bg-blue-300" : ""
                        }`}
                      onMouseDown={handleMouseDown}
                    >
                      <div className="w-12 h-1 bg-gray-400 rounded-full group-hover:bg-gray-600 transition-colors duration-200"></div>
                    </div>
                  )}
                </div>
              </>
            )}

            <ChatSection
              messages={messages}
              showToolCalls={showToolCalls}
              setMessages={setMessages}
              isLoading={isStreaming}
            />
          </div>

          {/* Right panels */}
          {isAuthenticated && sessionId && activePanel === "files" && (
            <FilePanel
              onFileListUpdate={setUploadedFiles}
              togglePanel={togglePanel}
            />
          )}

          {isAuthenticated && activePanel === "upload" && (
            <UploadPanel
              onFilesUploaded={handleFilesUploaded}
              onClose={() => togglePanel(null)}
              existingFilenames={uploadedFiles.map((f) => f.name)}
              onDuplicateDetected={handleDuplicateConfirm}
              setIsUploading={setIsUploading}
            />
          )}

          {isAuthenticated && activePanel === "library" && (
            <ToolsPanel togglePanel={togglePanel} />
          )}

          {isAuthenticated && activePanel === "llm_select" && (
            <LLMSelectPanel togglePanel={togglePanel} />
          )}

          <Rightbar
            activePanel={activePanel}
            togglePanel={togglePanel}
            createNewSession={createNewSession}
            isLoading={isLoading}
            isStreaming={isStreaming}
            isUploading={isUploading}
          />
        </div>

        {/* Input bar */}

        <InputBar
          key={sessionId}
          showToolCalls={showToolCalls}
          setShowToolCalls={setShowToolCalls}
          isUploading={isUploading}
          isStreaming={isStreaming}
          isLoading={isLoading}
          onSend={handleSendMessage}
          cancelStream={cancelStream}
        />
      </div>

      {duplicatePopup && (
        <Popup
          message={duplicatePopup}
          onConfirm={handleContinueUpload}
          onCancel={() => setDuplicatePopup(null)}
        />
      )}
    </>
  );
}
