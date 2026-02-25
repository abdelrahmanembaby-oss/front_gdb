import api from "@/axios/Axios";
import { useAuth } from "@/hooks/useAuth";
import { useSSE } from "@/hooks/useSSE";
import { useStreaming } from "@/hooks/useStreaming";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import Rightbar from "../Rightbar/Rightbar";
import ChatSection from "./ChatSection/ChatSection";
import InputBar from "./InputBar/InputBar";
import ToggleMapButton from "./MapSection/ToggleMapButton";
import Legend from "./MapSection/Legend";
import { useInitialTaskSync } from "@/hooks/useInitialTaskSync";
import { useSessionInit } from "../hooks/useSessionInit";
import { useMapResizer } from "../hooks/useMapResizer";

const MapDrawer = React.lazy(() => import("./MapSection/MapDrawer"));

import {
  setIsExpanded,
  clearLayers,
} from "../../../redux/slices/mapSlice";
import { setActivePanel } from "../../../redux/slices/sessionSlice";
import type { Message } from "../../../types/chat.types";
import type { SessionInfo } from "../../../types/session.types";

export default function MainPanel() {
  const { id: sessionId } = useParams<{ id: string }>();
  useInitialTaskSync(sessionId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLogin } = useAuth();
  const { isConnected, streamStatus, streamError, reconnect } = useSSE();
  const dispatch = useDispatch();

  const containerRef = useRef<HTMLDivElement | null>(null);

  // Phase 1: Custom Hooks
  const {
    messages,
    setMessages,
    isSessionReady,
    triggerAutoName,
    isLoading
  } = useSessionInit({ sessionId, isAuthenticated });

  const {
    mapHeight,
    isDragging,
    isMapExpanded,
    shouldRenderMap,
    handleMouseDown,
    toggleMap
  } = useMapResizer(containerRef);

  // ------------------------
  // Session actions
  // ------------------------
  const [forceScrollToken, setForceScrollToken] = useState(0);

  // Mutation: Create session
  const createSession = useMutation({
    mutationFn: async () => {
      const res = await api.post("/session");
      return res.data;
    },
    onSuccess: (newSession) => {
      queryClient.setQueryData<SessionInfo[]>(["sessions"], (old) =>
        old ? [newSession, ...old] : [newSession]
      );
      navigate(`/session/${newSession.session_id}`);
    },
  });

  const handleCreateSession = useCallback(() => {
    if (!isAuthenticated) {
      openLogin();
    } else {
      createSession.mutate();
    }
  }, [isAuthenticated, openLogin, createSession]);

  const [showToolCalls, setShowToolCalls] = useState<boolean>(() => {
    const saved = localStorage.getItem("showToolCalls");
    return saved ? JSON.parse(saved) : false;
  });

  // Streaming
  const { streamResponse, isStreaming, cancelStream } = useStreaming({
    setMessages,
    onComplete: () => {
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey as Array<string>;
          const rootKey = key[0];
          const sessionMatch = key[1] === sessionId;
          return sessionMatch && ["allFiles", "thematicMaps"].includes(rootKey);
        },
      });
      queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
    },
  });

  // Persist showToolCalls
  useEffect(() => {
    localStorage.setItem("showToolCalls", JSON.stringify(showToolCalls));
  }, [showToolCalls]);

  // Cancel stream if session changes
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      cancelStream();
      currentSessionIdRef.current = sessionId;
      dispatch(setIsExpanded(false));
      dispatch(clearLayers());
    }
  }, [sessionId, cancelStream, dispatch]);

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isStreaming || !isSessionReady || !sessionId)
        return;

      try {
        const isFirstMessage = messages.length === 0;
        const humanMessage: Message = {
          id: crypto.randomUUID(),
          content: text,
          additional_kwargs: { created_at: new Date().toISOString() },
          type: "human",
        };

        setMessages((prev) => [...prev, humanMessage]);
        setForceScrollToken((prev) => prev + 1);

        if (isFirstMessage) {
          triggerAutoName(sessionId, text);
        }

        await streamResponse(text, undefined);
      } catch (error) {
        console.error("Send message error:", error);
      }
    },
    [
      sessionId,
      isStreaming,
      isSessionReady,
      streamResponse,
      messages.length,
      triggerAutoName,
      setMessages
    ]
  );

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
                  className="absolute top-0 left-0 right-0 z-20 bg-white shadow-lg border-b border-gray-200"
                  style={{
                    height: isMapExpanded ? `${mapHeight}%` : "0%",
                    transition: isDragging ? "none" : "height 0.2s ease-in-out",
                    overflow: "hidden",
                    visibility: isMapExpanded || shouldRenderMap ? "visible" : "hidden",
                  }}
                >
                  {shouldRenderMap && (
                    <React.Suspense fallback={<div className="w-full h-full bg-gray-100 animate-pulse" />}>
                      <MapDrawer isExpanded={isMapExpanded} />
                    </React.Suspense>
                  )}
                  {isMapExpanded && <Legend />}

                  {isMapExpanded && (
                    <div
                      className={`z-30 absolute -bottom-2 left-0 right-0 h-4 cursor-ns-resize flex items-center justify-center group ${isDragging ? "bg-blue-300/30" : ""
                        }`}
                      onMouseDown={handleMouseDown}
                    >
                      <div className="w-12 h-1.5 bg-gray-300 rounded-full group-hover:bg-gray-500 transition-colors duration-200 shadow-sm"></div>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex-1 flex flex-col overflow-hidden h-full">
              <ChatSection
                messages={messages}
                showToolCalls={showToolCalls}
                setMessages={setMessages}
                forceScrollToken={forceScrollToken}
                onCreateSession={handleCreateSession}
                isCreatingSession={createSession.isPending}
              />
            </div>
          </div>

          {sessionId && (
            <Rightbar
              isStreaming={isStreaming}
              isLoading={isLoading}
            />
          )}
        </div>

        {streamStatus === "degraded" && (
          <div className="mx-6 mb-3 flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            <span>
              {streamError || "Stream paused; retrying."}
            </span>
            <button
              type="button"
              className="rounded-md border border-amber-400 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200"
              onClick={reconnect}
            >
              Reconnect now
            </button>
          </div>
        )}

        {sessionId && (
          <InputBar
            key={sessionId}
            showToolCalls={showToolCalls}
            setShowToolCalls={setShowToolCalls}
            isStreaming={isStreaming}
            isLoading={isLoading}
            onSend={handleSendMessage}
            cancelStream={cancelStream}
          />
        )}


      </div>
    </>
  );
}
