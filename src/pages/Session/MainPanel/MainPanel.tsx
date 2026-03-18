import api from "@/axios/Axios";
import { useAuth } from "@/hooks/useAuth";
import { useSSE } from "@/hooks/useSSE";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Rightbar from "../Rightbar/Rightbar";
import ChatSection from "./ChatSection/ChatSection";
import InputBar from "./InputBar/InputBar";
import MapSection from "./MapSection/MapSection";
import TableSection from "./TableSection/TableSection";
import { useInitialTaskSync } from "@/hooks/useInitialTaskSync";
import { useDrawerLayout } from "../hooks/useDrawerLayout";
import { useSession } from "../context/SessionContext";
import { useSelector } from "react-redux";
import { selectIsExpanded, selectIsTableExpanded } from "@/redux/slices/mapSlice";

import type { SessionInfo } from "../../../types/session.types";

export default function MainPanel() {
  const { 
    sessionId, 
  } = useSession();

  useInitialTaskSync(sessionId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLogin } = useAuth();
  const { streamStatus, streamError, reconnect } = useSSE();
  
  const containerRef = useRef<HTMLDivElement | null>(null);

  const {
    mapHeight,
    tableHeight,
    isDragging,
    handleMapMouseDown,
    handleTableMouseDown,
    toggleMap,
    shouldRenderMap,
    shouldRenderTable,
  } = useDrawerLayout(containerRef);

  const isMapExpanded = useSelector(selectIsExpanded);
  const isTableExpanded = useSelector(selectIsTableExpanded);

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
    <div 
      ref={containerRef}
      className="flex flex-col flex-1 overflow-hidden transition-all duration-300 relative bg-white"
    >
      {/* 🚀 Uniform Layout Container */}
      <div className="flex w-full h-full overflow-hidden relative">
        {/* Main Content (Chat + Rightbar) */}
        <div className="relative w-full flex-1 flex flex-col overflow-hidden h-full">
          <div className="flex-1 flex flex-col overflow-hidden h-full">
            <ChatSection
              onCreateSession={handleCreateSession}
              isCreatingSession={createSession.isPending}
            />
          </div>
          
          {/* Input Bar is inside the main flex stack */}
          {sessionId && (
            <InputBar key={sessionId} />
          )}
        </div>

        {sessionId && (
          <Rightbar />
        )}

        {/* Drawers sit on top of everything inside the shared container */}
        {isAuthenticated && sessionId && (
          <>
            <MapSection
              isMapExpanded={isMapExpanded}
              shouldRenderMap={shouldRenderMap}
              mapHeight={mapHeight}
              isDragging={isDragging}
              handleMouseDown={handleMapMouseDown}
              toggleMap={toggleMap}
            />
            
            <TableSection
              isTableExpanded={isTableExpanded}
              shouldRenderTable={shouldRenderTable}
              tableHeight={tableHeight}
              isDragging={isDragging}
              handleMouseDown={handleTableMouseDown}
            />
          </>
        )}
      </div>

      {streamStatus === "degraded" && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[100] flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50/90 backdrop-blur-md px-4 py-2 text-sm text-amber-900 shadow-lg">
          <span>{streamError || "Stream paused; retrying."}</span>
          <button
            type="button"
            className="rounded-md border border-amber-400 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200"
            onClick={reconnect}
          >
            Reconnect now
          </button>
        </div>
      )}
    </div>
  );
}
