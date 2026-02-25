import api from "@/axios/Axios";
import { useAuth } from "@/hooks/useAuth";
import { useSSE } from "@/hooks/useSSE";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Rightbar from "../Rightbar/Rightbar";
import ChatSection from "./ChatSection/ChatSection";
import InputBar from "./InputBar/InputBar";
import MapSection from "./MapSection/MapSection";
import { useInitialTaskSync } from "@/hooks/useInitialTaskSync";
import { useMapResizer } from "../hooks/useMapResizer";
import { useSession } from "../context/SessionContext";

import type { SessionInfo } from "../../../types/session.types";

export default function MainPanel() {
  const { 
    sessionId, 
    messages, 
    setMessages, 
    isSessionReady, 
    isStreaming, 
    cancelStream, 
    handleSendMessage, 
    showToolCalls, 
    setShowToolCalls,
    forceScrollToken,
    isLoading
  } = useSession();

  useInitialTaskSync(sessionId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLogin } = useAuth();
  const { streamStatus, streamError, reconnect } = useSSE();
  
  const containerRef = useRef<HTMLDivElement | null>(null);

  const {
    mapHeight,
    isDragging,
    isMapExpanded,
    shouldRenderMap,
    handleMouseDown,
    toggleMap
  } = useMapResizer(containerRef);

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
              <MapSection
                isMapExpanded={isMapExpanded}
                shouldRenderMap={shouldRenderMap}
                mapHeight={mapHeight}
                isDragging={isDragging}
                handleMouseDown={handleMouseDown}
                toggleMap={toggleMap}
              />
            )}

            <div className="flex-1 flex flex-col overflow-hidden h-full">
              <ChatSection
                onCreateSession={handleCreateSession}
                isCreatingSession={createSession.isPending}
              />
            </div>
          </div>

          {sessionId && (
            <Rightbar />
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
          />
        )}


      </div>
    </>
  );
}
