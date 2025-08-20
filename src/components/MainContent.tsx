import React, { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import type { Message } from "../App";

interface MainContentProps {
  messages: Message[];
  isFilePanelCollapsed: boolean;
}

const MainContent: React.FC<MainContentProps> = ({
  messages,
  isFilePanelCollapsed,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const renderMessageContent = (msg: Message) => {
    return <ReactMarkdown>{msg.content}</ReactMarkdown>;
  };

  return (
    <div
      className={`flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-white transition-all duration-300 ${isFilePanelCollapsed ? "pr-4" : "pr-80"
        }`}
    >
      {messages.length === 0 ? (
        <div className="text-center">
          <div className="flex flex-col items-center justify-center">
            <img
              src="/GriidAiLogo.png"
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
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex items-end ${msg.sender === "user" ? "justify-end pr-6" : "justify-start"
                }`}
            >
              {msg.sender === "ai" && (
                <div className="w-8 h-8 mr-2 flex-shrink-0" />
              )}
              <div
                className={`relative p-3 sm:p-4 pr-16 rounded-2xl text-sm shadow leading-snug
              max-w-full sm:max-w-[85%] min-w-[9rem]
              ${msg.sender === "user"
                    ? "bg-blue-50 text-gray-900 rounded-br-none"
                    : "bg-gray-100 text-gray-900 rounded-bl-none"
                  }`}
              >
                {renderMessageContent(msg)}
                {msg.timestamp && (
                  <span className="absolute bottom-1 right-3 text-[11px] text-gray-500 whitespace-nowrap">
                    {msg.timestamp}
                  </span>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
};

export default MainContent;
