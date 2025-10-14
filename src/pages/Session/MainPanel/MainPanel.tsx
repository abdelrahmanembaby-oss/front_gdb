import { useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import Popup from "../../../components/Popup";
import { useAuth } from "../../../hooks/useAuth";
import {
  selectIsExpanded,
  setIsExpanded,
  toggleExpanded,
} from "../../../redux/slices/mapSlice";
import type { Message } from "../../../types/Message";
import type { PanelType } from "../../../types/PanelType";
import type { UploadedFile } from "../../../types/UploadedFile";
import FilePanel from "../Rightbar/FilePanel";
import LLMSelectPanel from "../Rightbar/LLMSelectPanel";
import Rightbar from "../Rightbar/Rightbar";
import ToolsPanel from "../Rightbar/ToolsPanel";
import UploadPanel from "../Rightbar/UploadPanel/UploadPanel";
import ChatSection from "./ChatSection";
import InputBar from "./InputBar";
import MapDrawer from "./MapDrawer/MapDrawer";
import ToggleMapButton from "./MapDrawer/ToggleMapButton";

interface MainPanelProps {
  messages: Message[];
  isStreaming: boolean;
  isLoading: boolean;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  createNewSession: (text: string) => Promise<void>;
  cancelStream: () => void;
  handleSendMessage: (text: string) => void;
}

const MainPanel: React.FC<MainPanelProps> = ({
  messages,
  setMessages,
  createNewSession,
  isLoading,
  isStreaming,
  cancelStream,
  handleSendMessage,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  // UI state managed in MainPanel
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

  // Map drawer state
  const dispatch = useDispatch();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isMapExpanded = useSelector(selectIsExpanded);
  const [mapHeight, setMapHeight] = useState(60);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartHeight, setDragStartHeight] = useState(60);

  // Persist showToolCalls preference
  useEffect(() => {
    localStorage.setItem("showToolCalls", JSON.stringify(showToolCalls));
  }, [showToolCalls]);

  // Reset UI state when authentication changes
  useEffect(() => {
    if (!isAuthenticated) {
      setUploadedFiles([]);
      setIsUploading(false);
      setDuplicatePopup(null);
      setOnContinueDuplicate(null);
      setActivePanel(null);
    }
  }, [isAuthenticated]);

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
    [mapHeight, isMapExpanded, dispatch]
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

  const currentMapHeight = isMapExpanded ? mapHeight : 0;

  return (
    <>
      <div className="flex flex-col flex-1 overflow-hidden transition-all duration-300">
        <div className={`flex w-full h-full overflow-hidden`}>
          {/* Left main section (map + chat) */}
          <div
            ref={containerRef}
            className="relative w-full flex-1 flex flex-col overflow-hidden h-full"
          >
            {isAuthenticated && sessionId && (
              <>
                {/* Floating toggle button */}
                <ToggleMapButton
                  isMapExpanded={isMapExpanded}
                  toggleMap={toggleMap}
                />
                {/* Map section */}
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
                    <>
                      <div
                        className={`z-20 absolute -bottom-2 left-0 right-0 h-2 cursor-ns-resize bg-gray-200 hover:bg-gray-300 transition-colors duration-200 flex items-center justify-center group ${
                          isDragging ? "bg-blue-300" : ""
                        }`}
                        onMouseDown={handleMouseDown}
                      >
                        <div className="w-12 h-1 bg-gray-400 rounded-full group-hover:bg-gray-600 transition-colors duration-200"></div>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}

            {/* Chat section */}
            <ChatSection
              messages={messages}
              showToolCalls={showToolCalls}
              setMessages={setMessages}
            />
          </div>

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

        <div
          className={`w-full sticky bottom-0 z-20 bg-white border-t border-gray-200 ${
            !isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
          }`}
        >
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
};

export default MainPanel;
