import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import {
  selectIsExpanded,
  setIsExpanded,
  toggleExpanded,
} from "../../../redux/slices/mapSlice";
import type { Message } from "../../../types/Message";
import type { PanelType } from "../../../types/PanelType";
import FilePanel from "../Rightbar/FilePanel";
import LLMSelectPanel from "../Rightbar/LLMSelectPanel";
import Rightbar from "../Rightbar/Rightbar";
import ToolsPanel from "../Rightbar/ToolsPanel";
import UploadModal from "../Rightbar/Upload/Upload";
import Disclaimer from "./Disclaimer";
import MapDrawer from "./MapDrawer/MapDrawer";
import ToggleMapButton from "./MapDrawer/ToggleMapButton";
import MessageWithTools from "./MessageWithTools";
import MessageWithoutTools from "./MessageWithoutTools";
import RunningTasks from "./RunningTasks";
import type { SSEMessage } from "../../../types/SSEMessage";
import { useSSE } from "../../../hooks/useSSE";
import ChatSection from "./ChatSection";

interface ChatAreaProps {
  messages: Message[];
  hideToolCalls: boolean;
  isUploading: boolean;
  isStreaming: boolean;
  isLoading: boolean;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  setUploadedFiles: (files: any[]) => void;
  onFilesUploaded: () => void;
  existingFilenames: string[];
  handleDuplicateConfirm: (message: string, onContinue: () => void) => void;
  setIsUploading: React.Dispatch<React.SetStateAction<boolean>>;
  createNewSession: (text: string) => Promise<void>;
}

const ChatArea: React.FC<ChatAreaProps> = ({
  messages,
  hideToolCalls,
  setMessages,
  setUploadedFiles,
  onFilesUploaded,
  existingFilenames,
  handleDuplicateConfirm,
  setIsUploading,
  createNewSession,
  isLoading,
  isStreaming,
  isUploading,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();

  const [activePanel, setActivePanel] = useState<PanelType>(null);
  const dispatch = useDispatch();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isMapExpanded = useSelector(selectIsExpanded);
  const [mapHeight, setMapHeight] = useState(60); // Default 60%
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartHeight, setDragStartHeight] = useState(60);

  const togglePanel = (panel: PanelType) => {
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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
    [mapHeight, isMapExpanded]
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      requestAnimationFrame(() => {
        if (!containerRef.current) return;

        const containerRect = containerRef.current.getBoundingClientRect();
        const deltaY = e.clientY - dragStartY;
        const containerHeight = containerRect.height;
        const deltaPercent = (deltaY / containerHeight) * 100;

        let newHeight = dragStartHeight + deltaPercent;
        newHeight = Math.max(10, Math.min(90, newHeight));

        setMapHeight(newHeight);
      });
    },
    [isDragging, dragStartY, dragStartHeight]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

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

  const toggleMap = () => {
    dispatch(toggleExpanded());
  };

  const filteredMessages = messages.filter(
    (msg) => !msg.additional_kwargs?.is_task_update
  );

  const currentMapHeight = isMapExpanded ? mapHeight : 0;
  const chatHeight = 100 - currentMapHeight;

  const { subscribe } = useSSE();

  const handleSSEMessage = useCallback(
    (msg: SSEMessage) => {
      const data = msg.data;
      if (!data || data.session_id !== sessionId) return;

      switch (msg.type) {
        case "AGENT_RESPONSE":
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              type: "ai",
              content: data.message,
              isStreaming: false,
              isAnalyzing: false,
              additional_kwargs: {
                created_at: new Date().toISOString(),
              },
            },
          ]);
          break;

        default:
          break;
      }
    },
    [sessionId, setMessages]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  return (
    <div className="flex w-full h-full overflow-hidden">
      {/* Left main section (map + chat) */}
      <div
        ref={containerRef}
        className="relative flex-1 flex flex-col overflow-hidden h-full"
      >
        {/* Floating toggle button */}
        <ToggleMapButton isMapExpanded={isMapExpanded} toggleMap={toggleMap} />
        {/* Map section */}
        <div
          className="overflow-hidden relative"
          style={{
            height: `${currentMapHeight}%`,
            minHeight: isMapExpanded ? "10%" : "0%",
            transition: isDragging ? "none" : "height 0.3s ease-in-out",
          }}
        >
          <MapDrawer isExpanded={isMapExpanded} />

          {isMapExpanded && (
            <div
              className={`z-40 absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize bg-gray-200 hover:bg-gray-300 transition-colors duration-200 flex items-center justify-center group ${
                isDragging ? "bg-blue-300" : ""
              }`}
              onMouseDown={handleMouseDown}
            >
              <div className="w-12 h-1 bg-gray-400 rounded-full group-hover:bg-gray-600 transition-colors duration-200"></div>
            </div>
          )}
        </div>

        {/* Chat section */}
        <ChatSection
          messages={messages}
          hideToolCalls={hideToolCalls}
          setMessages={setMessages}
          sessionId={sessionId}
          isDragging={isDragging}
          chatHeight={chatHeight}
        />
      </div>

      {isAuthenticated && sessionId && activePanel === "files" && (
        <FilePanel
          onFileListUpdate={setUploadedFiles}
          togglePanel={togglePanel}
        />
      )}

      {isAuthenticated && activePanel === "upload" && (
        <UploadModal
          onFilesUploaded={onFilesUploaded}
          onClose={() => togglePanel(null)}
          existingFilenames={existingFilenames}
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
  );
};

export default ChatArea;
