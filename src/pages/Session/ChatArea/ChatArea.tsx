import React, { useEffect, useRef } from "react";
import type { Message } from "../../../types/Message";
import Disclaimer from "./Disclaimer";
import ChatMessage from "./Message";

interface ChatAreaProps {
  sessionId: string | undefined;
  messages: Message[];
  isFilePanelCollapsed: boolean;
}

const ChatArea: React.FC<ChatAreaProps> = ({
  sessionId,
  messages,
  isFilePanelCollapsed,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div
      className={`flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-white transition-all duration-300 ${isFilePanelCollapsed ? "pr-4" : "pr-80"
        }`}
    >
      {messages.length === 0 || !sessionId ? (
        <div className="text-center">
          <div className="flex flex-col items-center justify-center gap-4">
            <img
              src="/logo.png"
              alt="GriidAi Logo"
              className="h-12 object-contain"
            />
            <p className="text-gray-500 text-base">
              Simplify Spatial Engineering
            </p>
          </div>

          <Disclaimer />
        </div>
      ) : (
        <div className="w-full max-w-6xl mx-auto space-y-5">
          {messages
            .filter(
              (msg) =>
                msg.type === "human" ||
                (msg.type === "ai" &&
                  (msg.content || msg.isStreaming || msg.isAnalyzing))
            )
            .map((msg) => (
              <ChatMessage msg={msg} />
            ))}
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
};

export default ChatArea;
