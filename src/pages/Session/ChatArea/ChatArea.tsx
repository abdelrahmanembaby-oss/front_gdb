import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import type { Message } from "../../../types/Message";
import type { PanelType } from "../../../types/PanelType";
import FilePanel from "../Rightbar/FilePanel";
import MapPanel from "../Rightbar/MapPanel/MapPanel";
import Rightbar from "../Rightbar/Rightbar";
import TablePanel from "../Rightbar/TablePanel";
import UploadModal from "../Rightbar/Upload/Upload";
import Disclaimer from "./Disclaimer";
import MapDrawer from "./MapDrawer";
import MessageWithTools from "./MessageWithTools";
import MessageWithoutTools from "./MessageWithoutTools";
import RunningTasks from "./RunningTasks";

interface ChatAreaProps {
  messages: Message[];
  hideToolCalls: boolean;
  isStreaming: boolean;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  setUploadedFiles: (files: any[]) => void;
  onFilesUploaded: () => void;
  existingFilenames: string[];
  handleDuplicateConfirm: (message: string, onContinue: () => void) => void;
  setIsUploading: React.Dispatch<React.SetStateAction<boolean>>;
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
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();

  const [activePanel, setActivePanel] = useState<PanelType>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isMapExpanded, setMapExpanded] = useState(false);
  const [mapHeight, setMapHeight] = useState(30); // Default 30%
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartHeight, setDragStartHeight] = useState(30);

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
        setMapExpanded(true);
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
    setMapExpanded((prev) => !prev);
  };

  const filteredMessages = messages.filter(
    (msg) => !msg.additional_kwargs?.is_task_update
  );

  const currentMapHeight = isMapExpanded ? mapHeight : 0;
  const chatHeight = 100 - currentMapHeight;

  return (
    <div className="flex w-full h-screen">
      {/* Left main section (map + chat) */}
      <div
        ref={containerRef}
        className="relative flex-1 flex flex-col overflow-hidden"
      >
        {/* Floating toggle button */}
        <button
          onClick={toggleMap}
          className="cursor-pointer absolute top-2 left-1/2 transform -translate-x-1/2 z-50 bg-white border border-gray-300 rounded shadow px-3 py-1 hover:bg-gray-100 transition-all"
        >
          {isMapExpanded ? "Hide Map" : "Show Map"}
        </button>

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
        <div
          className={`overflow-y-auto px-4 sm:px-10 py-6 bg-white 
            `}
          style={{
            height: `${chatHeight}%`,
            transition: isDragging ? "none" : "height 0.3s ease-in-out",
          }}
        >
          {messages.length === 0 || !sessionId ? (
            <Disclaimer />
          ) : (
            <div className="w-full max-w-6xl mx-auto space-y-5">
              {filteredMessages.map((msg) =>
                hideToolCalls ? (
                  <MessageWithoutTools
                    key={msg.id || crypto.randomUUID()}
                    msg={msg}
                  />
                ) : (
                  <MessageWithTools
                    key={msg.id || crypto.randomUUID()}
                    msg={msg}
                  />
                )
              )}
              <RunningTasks setMessages={setMessages} />
              <div ref={bottomRef} className="h-4" />
            </div>
          )}
        </div>
      </div>

      {isAuthenticated && sessionId && activePanel === "files" && (
        <FilePanel
          onFileListUpdate={setUploadedFiles}
          togglePanel={togglePanel}
        />
      )}

      {isAuthenticated && sessionId && activePanel === "table" && (
        <TablePanel togglePanel={togglePanel} />
      )}
      {isAuthenticated && sessionId && activePanel === "map" && (
        <MapPanel togglePanel={togglePanel} />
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

      {/* Right sidebar (fixed width) */}
      {isAuthenticated && sessionId && (
        <Rightbar activePanel={activePanel} togglePanel={togglePanel} />
      )}
    </div>
  );
};

export default ChatArea;
