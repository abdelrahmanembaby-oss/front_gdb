import React, { useState } from "react";
import { Modal, ModalBody, ModalContent, ModalHeader } from "@heroui/react";
import { LuBrainCircuit } from "react-icons/lu";
import { MarkdownRenderer } from "../../../../components/MarkdownRenderer";
import StreamingBubblePlaceholder from "../../../../components/StreamingBubblePlaceholder";
import StreamingCursor from "../../../../components/StreamingCursor";
import ThinkingIndicator from "../../../../components/ThinkingIndicator";
import type { Message } from "../../../../types/chat.types";

type MessageWithoutToolsProps = {
  msg: Message;
  showModelBadge?: boolean;
};

const MessageWithoutTools = React.memo(({ msg, showModelBadge = false }: MessageWithoutToolsProps) => {
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const [routingOpen, setRoutingOpen] = useState(false);
  const reasoning = msg.reasoning || null;
  const routingReasoning =
    msg.routing_reasoning || msg.additional_kwargs?.routing_reasoning || null;
  const selectedModel =
    msg.selected_model || msg.additional_kwargs?.selected_model || null;

  const renderAssistantMeta = () => {
    if (!reasoning && !routingReasoning && !selectedModel) return null;

    return (
      <div className="flex flex-wrap justify-end gap-1 mb-1">
        {showModelBadge && selectedModel && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-semibold tracking-wide border border-amber-200">
            {selectedModel}
          </span>
        )}
        {showModelBadge && routingReasoning && (
          <>
            <button
              type="button"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition-colors"
              aria-label="Show model routing reasoning"
              onClick={() => setRoutingOpen(true)}
            >
              <LuBrainCircuit size={12} />
              <span className="text-[10px] font-semibold tracking-wide">Model Routing</span>
            </button>
            <Modal
              isOpen={routingOpen}
              onOpenChange={setRoutingOpen}
              size="lg"
              scrollBehavior="inside"
              backdrop="blur"
            >
              <ModalContent>
                <ModalHeader className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Model Routing Reasoning
                </ModalHeader>
                <ModalBody className="pb-4">
                  <p className="text-xs text-gray-700 whitespace-pre-wrap break-words leading-relaxed">
                    {routingReasoning}
                  </p>
                </ModalBody>
              </ModalContent>
            </Modal>
          </>
        )}
        {reasoning && (
          <>
            <button
              type="button"
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#2C798C]/10 text-[#2C798C] hover:bg-[#2C798C]/20 transition-colors"
              aria-label="Show reasoning"
              onClick={() => setReasoningOpen(true)}
            >
              <LuBrainCircuit size={12} />
              <span className="text-[10px] font-semibold tracking-wide">Reasoning</span>
            </button>
            <Modal
              isOpen={reasoningOpen}
              onOpenChange={setReasoningOpen}
              size="lg"
              scrollBehavior="inside"
              backdrop="blur"
            >
              <ModalContent>
                <ModalHeader className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Agent Reasoning
                </ModalHeader>
                <ModalBody className="pb-4">
                  <p className="text-xs text-gray-700 whitespace-pre-wrap break-words leading-relaxed">
                    {reasoning}
                  </p>
                </ModalBody>
              </ModalContent>
            </Modal>
          </>
        )}
      </div>
    );
  };

  const renderMessageContent = () => {
    // Case 1: AI is thinking (streaming, no content yet, not analyzing, no tool calls)
    if (
      msg.type === "ai" &&
      msg.isStreaming &&
      !msg.content &&
      !msg.isAnalyzing &&
      reasoning
    ) {
      return (
        <div className="space-y-3">
          {renderAssistantMeta()}
          <StreamingBubblePlaceholder />
        </div>
      );
    }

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
      if (!msg.content && (!msg.tool_calls || msg.tool_calls.length === 0)) {
        return <ThinkingIndicator />;
      }

      return (
        <div className="space-y-3">
          {renderAssistantMeta()}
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
          {renderAssistantMeta()}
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
        {msg.type === "ai" && renderAssistantMeta()}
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

  if (!msg.content && !(msg.isStreaming || msg.isAnalyzing || msg.tool_calls?.length || msg.reasoning)) {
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
