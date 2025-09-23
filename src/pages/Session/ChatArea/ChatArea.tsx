import React, { useEffect, useRef, useState } from "react";
import MapDrawer from "./MapDrawer";
import type { Message } from "../../../types/Message";
import Disclaimer from "./Disclaimer";
import MessageWithTools from "./MessageWithTools";
import MessageWithoutTools from "./MessageWithoutTools";
import RunningTasks from "./RunningTasks";

interface ChatAreaProps {
  sessionId: string | undefined;
  messages: Message[];
  isFilePanelCollapsed: boolean;
  hideToolCalls: boolean;
  isStreaming: boolean;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}

const ChatArea: React.FC<ChatAreaProps> = ({
  sessionId,
  messages,
  isFilePanelCollapsed,
  hideToolCalls,
  setMessages,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [isMapExpanded, setMapExpanded] = useState(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const filteredMessages = messages.filter(
    (msg) => !msg.additional_kwargs?.is_task_update
  );

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden">
      {/* Floating button */}
      <button
        onClick={() => setMapExpanded((prev) => !prev)}
        className="cursor-pointer absolute top-2 left-1/2 transform -translate-x-1/2 z-50 bg-white border border-gray-300 rounded shadow px-3 py-1 hover:bg-gray-100 transition-all"
      >
        {isMapExpanded ? "Collapse Map" : "Expand Map"}
      </button>

      {/* Map drawer */}
      <div
        className="transition-all duration-200 overflow-hidden"
        style={{ height: isMapExpanded ? "50%" : "0" }}
        onTransitionEnd={() => {
          bottomRef.current?.scrollIntoView({ behavior: "smooth" });
        }}
      >
        <MapDrawer isExpanded={isMapExpanded} />
      </div>

      {/* Chat area */}
      <div
        className={`flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-white transition-all duration-500 ${isFilePanelCollapsed ? "pr-4" : "pr-80"
          }`}
        style={{ height: isMapExpanded ? "50%" : "100%" }}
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
  );
};

export default ChatArea;
