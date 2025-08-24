import React, { useEffect, useRef } from "react";
import { MarkdownRenderer } from "../../components/MarkdownRenderer";
import type { Message } from "../../types/Message";
import ThreeDotsLoading from "../../components/ThreeDotsLoading";

interface ChatAreaProps {
  sessionId: string | null;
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

  const renderMessageContent = (msg: Message) => {
    // Initial thinking phase (empty content, just thinking)
    if (msg.type === "ai" && msg.isStreaming && !msg.content) {
      return (
        <div className="flex items-center gap-2">
          <ThreeDotsLoading />
          <span className="italic text-gray-500">Thinking...</span>
        </div>
      );
    }

    // Tool call analyzing phase (shows dots + "Performing analysis...")
    if (msg.type === "ai" && msg.isAnalyzing) {
      return (
        <div>
          <div className="flex items-center gap-2">
            <ThreeDotsLoading />
            <span className="italic text-gray-500">Performing analysis...</span>
          </div>
        </div>
      );
    }

    // Streaming content phase (shows content + dots)
    if (msg.type === "ai" && msg.isStreaming && msg.content) {
      return (
        <div className="relative">
          <MarkdownRenderer>{msg.content}</MarkdownRenderer>
          <div className="inline-flex items-center ml-1">
            <ThreeDotsLoading />
          </div>
        </div>
      );
    }

    // Normal completed message
    return <MarkdownRenderer>{msg.content}</MarkdownRenderer>;
  };

  const getTimestamp = (msg: Message) => {
    if (msg.additional_kwargs?.created_at) {
      const date = new Date(msg.additional_kwargs.created_at);
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div
      id="chat-container"
      className={`flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-white transition-all duration-300 ${
        isFilePanelCollapsed ? "pr-4" : "pr-80"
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

          <div className="mt-10 flex flex-wrap justify-center gap-6 max-w-5xl mx-auto w-full">
            <div className="w-72 p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left">
              <h4 className="font-semibold text-sm flex items-center gap-2">
                🌍 Search Datasets
              </h4>
              <p className="text-sm mt-1 text-gray-600">
                Satellite imagery and .csv files
              </p>
            </div>
            <div className="w-72 p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left">
              <h4 className="font-semibold text-sm flex items-center gap-2">
                ⭐ Capabilities
              </h4>
              <p className="text-sm mt-1 text-gray-600">
                Remembers what user said earlier in the conversation
              </p>
            </div>
            <div className="w-72 p-5 bg-white border border-gray-200 rounded-lg shadow-sm text-left">
              <h4 className="font-semibold text-sm flex items-center gap-2">
                ⚠️ Limitations
              </h4>
              <p className="text-sm mt-1 text-gray-600">
                May occasionally generate incorrect information
              </p>
            </div>
          </div>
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
            .map((msg, idx) => (
              <div
                key={msg.id || idx}
                className={`flex items-end ${
                  msg.type === "human" ? "justify-end pr-6" : "justify-start"
                }`}
              >
                <div
                  className={`relative p-3 sm:p-4 pr-16 rounded-2xl text-sm shadow leading-snug
              max-w-full sm:max-w-[85%] min-w-[9rem]
              ${
                msg.type === "human"
                  ? "bg-blue-50 text-gray-900 rounded-br-none"
                  : "bg-gray-100 text-gray-900 rounded-bl-none"
              }`}
                >
                  {renderMessageContent(msg)}
                  <span className="absolute bottom-1 right-3 text-[11px] text-gray-500 whitespace-nowrap">
                    {getTimestamp(msg)}
                  </span>
                </div>
              </div>
            ))}
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
};

export default ChatArea;
