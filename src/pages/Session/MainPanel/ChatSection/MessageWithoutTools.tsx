import React, { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/react";
import { LuBrainCircuit } from "react-icons/lu";
import { MarkdownRenderer } from "../../../../components/MarkdownRenderer";
import StreamingCursor from "../../../../components/StreamingCursor";
import ThinkingIndicator from "../../../../components/ThinkingIndicator";
import type { Message } from "../../../../types/chat.types";

type MessageWithoutToolsProps = {
  msg: Message;
};

const MessageWithoutTools = React.memo(({ msg }: MessageWithoutToolsProps) => {
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const reasoning = msg.reasoning || null;

  const renderReasoningIcon = (text: string) => (
    <div className="flex justify-end mb-1">
      <Popover isOpen={reasoningOpen} onOpenChange={setReasoningOpen} placement="top-end" showArrow>
        <PopoverTrigger>
          <button
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#2C798C]/10 text-[#2C798C] hover:bg-[#2C798C]/20 transition-colors"
            aria-label="Show reasoning"
          >
            <LuBrainCircuit size={12} />
            <span className="text-[10px] font-semibold tracking-wide">Reasoning</span>
          </button>
        </PopoverTrigger>
        <PopoverContent className="max-w-sm p-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Agent Reasoning</p>
          <p className="text-xs text-gray-700 whitespace-pre-wrap leading-relaxed">{text}</p>
        </PopoverContent>
      </Popover>
    </div>
  );

  const renderMessageContent = () => {
    // Case 1: AI is thinking (streaming, no content yet, not analyzing, no tool calls)
    if (
      msg.type === "ai" &&
      msg.isStreaming &&
      !msg.content &&
      !msg.isAnalyzing &&
      (!msg.tool_calls || msg.tool_calls.length === 0)
    ) {
      return <ThinkingIndicator />;
    }

    // Case 2: AI is analyzing
    if (msg.type === "ai" && msg.isAnalyzing) {
      return (
        <div className="space-y-3">
          {reasoning && renderReasoningIcon(reasoning)}
          {msg.content && (
            <div className="relative">
              <MarkdownRenderer>{msg.content}</MarkdownRenderer>
            </div>
          )}
        </div>
      );
    }

    // Case 3: AI streaming content (not analyzing)
    if (msg.type === "ai" && msg.isStreaming && msg.content) {
      return (
        <div className="space-y-3">
          {reasoning && renderReasoningIcon(reasoning)}
          <div className="relative">
            <MarkdownRenderer>{msg.content}</MarkdownRenderer>
            <StreamingCursor />
          </div>
        </div>
      );
    }

    // Case 4: AI message with tool calls but no content - don't render anything
    if (msg.type === "ai" && !msg.content && msg.tool_calls && msg.tool_calls.length > 0) {
      return null;
    }

    // Default: just show the content (human or ai final message)
    return (
      <div className="space-y-3">
        {msg.type === "ai" && reasoning && renderReasoningIcon(reasoning)}
        <MarkdownRenderer>{msg.content}</MarkdownRenderer>
      </div>
    );
  };

  const getTimestamp = () => {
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

  // Skip tool responses entirely
  if (msg.type === "tool") return null;

  const messageContent = renderMessageContent();

  // If message content is null (like tool-only messages with no content), don't render the entire message container
  if (messageContent === null) return null;

  if (!msg.content && !(msg.isStreaming || msg.tool_calls?.length)) {
    return null;
  }


  return (
    <div
      className={`flex items-start gap-2 ${
        msg.type === "human" ? "justify-end pr-6" : "justify-start"
      }`}
    >
      {msg.type === "ai" && (
        <img
          src="/logo.png"
          alt="AI"
          className="w-6 h-6 rounded-full object-cover flex-shrink-0 mt-1"
        />
      )}
      <div
        className={`relative space-y-1 p-3 sm:p-4 pr-16 rounded-2xl text-sm shadow leading-snug break-words
              w-fit max-w-2xl min-w-[9rem]
              ${
                msg.type === "human"
                  ? "bg-blue-50 text-gray-900 rounded-br-none"
                  : "bg-gray-100 text-gray-900 rounded-bl-none"
              }`}
      >
        {messageContent}
        <span className="absolute bottom-1 right-3 text-[11px] text-gray-500 whitespace-nowrap">
          {getTimestamp()}
        </span>
      </div>
    </div>
  );
});

MessageWithoutTools.displayName = "MessageWithoutTools";

export default MessageWithoutTools;
