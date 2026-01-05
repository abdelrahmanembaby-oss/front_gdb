import React, { useMemo, useCallback } from "react";
import { MarkdownRenderer } from "../../../../components/MarkdownRenderer";
import ThreeDotsLoading from "../../../../components/ThreeDotsLoading";
import type { Message } from "../../../../types/chat.types";

type MessageWithoutToolsProps = {
  msg: Message;
};

const MessageWithoutTools = React.memo(({ msg }: MessageWithoutToolsProps) => {
  const isTemporaryWarning = msg.additional_kwargs?.is_temporary_warning;

  const appendTemporaryWarning = (content?: string) => {
    if (!isTemporaryWarning || !content) return content;
    return `${content}\n\n<span style="color: red;">⚠️ Temporary files are deleted every day at midnight (US/Eastern). If needed, make them permanent to avoid losing files.</span>`;
  };

  const renderMessageContent = () => {
    // Case 1: AI is thinking (streaming, no content yet, not analyzing, no tool calls)
    if (
      msg.type === "ai" &&
      msg.isStreaming &&
      !msg.content &&
      !msg.isAnalyzing &&
      (!msg.tool_calls || msg.tool_calls.length === 0)
    ) {
      return <ThreeDotsLoading />;
    }

    // Case 2: AI is analyzing
    if (msg.type === "ai" && msg.isAnalyzing) {
      return (
        <div className="space-y-3">
          {msg.content && (
            <div className="relative">
              <MarkdownRenderer>{appendTemporaryWarning(msg.content as string)}</MarkdownRenderer>
            </div>
          )}
          <div className="flex items-center gap-2">
            <ThreeDotsLoading />
            <span className="italic text-gray-500">Performing analysis...</span>
          </div>
        </div>
      );
    }

    // Case 3: AI streaming content (not analyzing)
    if (msg.type === "ai" && msg.isStreaming && msg.content) {
      return (
        <div className="relative space-y-3">
          <MarkdownRenderer>{appendTemporaryWarning(msg.content as string)}</MarkdownRenderer>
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
        <MarkdownRenderer>{appendTemporaryWarning(msg.content as string)}</MarkdownRenderer>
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
