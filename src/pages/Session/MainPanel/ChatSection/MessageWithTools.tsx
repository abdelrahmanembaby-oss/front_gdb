import {
  addToast,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
} from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import React, { useCallback, useState } from "react";
import { FaCheckCircle, FaSave } from "react-icons/fa";
import { LuBrainCircuit } from "react-icons/lu";
import { motion, AnimatePresence } from "framer-motion";
import api from "../../../../axios/Axios";
import { CodeBlock } from "../../../../components/CodeBlock";
import CollapsibleJSON from "../../../../components/CollapsibleJSON";
import { MarkdownRenderer } from "../../../../components/MarkdownRenderer";
import StreamingBubblePlaceholder from "../../../../components/StreamingBubblePlaceholder";
import StreamingCursor from "../../../../components/StreamingCursor";
import ThinkingIndicator from "../../../../components/ThinkingIndicator";
import type { Message, ToolCall } from "../../../../types/chat.types";
import { toolCallArgsToHide } from "../../../../utils/data";
import formatJSON from "../../../../utils/formatJSON";

type MessageWithToolsProps = {
  msg: Message;
  showModelBadge?: boolean;
};

const MessageWithTools = React.memo(({ msg, showModelBadge = false }: MessageWithToolsProps) => {
  const [expandedToolCalls, setExpandedToolCalls] = useState<Set<string>>(
    new Set()
  );
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const [routingOpen, setRoutingOpen] = useState(false);

  const cleanContent = typeof msg.content === "string" ? msg.content : "";
  const reasoning = msg.reasoning || null;
  const routingReasoning =
    msg.routing_reasoning || msg.additional_kwargs?.routing_reasoning || null;
  const selectedModel =
    msg.selected_model || msg.additional_kwargs?.selected_model || null;

  const toggleToolCall = useCallback((toolCallId: string) => {
    setExpandedToolCalls((prev) => {
      const newSet = new Set(prev);
      newSet.has(toolCallId)
        ? newSet.delete(toolCallId)
        : newSet.add(toolCallId);
      return newSet;
    });
  }, []);

  const saveCodeMutation = useMutation({
    mutationFn: async ({
      toolCall,
      type,
    }: {
      toolCall: ToolCall;
      type: "tool" | "workflow";
    }) => {
      const code = toolCall.args?.code;
      const description = toolCall.args?.description || "";

      if (!code) throw new Error("No code found in tool call");

      // Unified endpoint
      const { data } = await api.post("/dev/python-codes", {
        toolcall_id: toolCall.id,
        code,
        description,
        type,
      });

      return data;
    },
    onSuccess: (_, { type }) => {
      addToast({
        title:
          type === "tool"
            ? "Saved as Tool successfully!"
            : "Saved as Workflow successfully!",
        color: "success",
      });
    },
    onError: (err: any) => {
      if (err.response?.status === 400) {
        // Backend already returns 400 if toolcall_id exists
        addToast({
          title: err.response.data.detail || "Code already saved",
          color: "warning",
        });
      } else {
        addToast({ title: "Failed to save code", color: "danger" });
      }
    },
  });

  const renderToolCalls = (toolCalls?: ToolCall[]) => {
    if (!toolCalls?.length) return null;

    return (
      <div className="mt-3 space-y-2">
        {toolCalls.map((toolCall, index) => {
          const filteredArgs = Object.fromEntries(
            Object.entries(toolCall.args || {}).filter(
              ([key]) => !toolCallArgsToHide.includes(key)
            )
          );

          const isExpanded = expandedToolCalls.has(toolCall.id);
          const isPythonTool = toolCall.name === "run_python";

          // Different styling for Python tools vs other tools
          const badgeClasses = isPythonTool
            ? "bg-purple-100 text-purple-800 border border-purple-200"
            : "bg-blue-100 text-blue-800 border border-blue-200";

          const headerBgClass = isPythonTool ? "bg-purple-50" : "bg-gray-50";
          const borderClass = isPythonTool ? "border-purple-200" : "border-gray-200";

          return (
            <div
              key={toolCall.id || index}
              className={`border rounded-lg overflow-hidden ${borderClass}`}
            >
              <div className={`flex items-center justify-between ${headerBgClass} px-3 py-2 border-b ${borderClass}`}>
                <button
                  onClick={() => toggleToolCall(toolCall.id)}
                  className="cursor-pointer flex-1 text-left text-xs font-medium text-gray-700 flex items-center gap-2"
                >
                  <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${badgeClasses}`}>
                    {isPythonTool ? "🐍" : "🔧"} {isPythonTool ? "Python" : `Tool - ${toolCall.name}`}
                  </span>
                  <motion.svg
                    animate={{ rotate: isExpanded ? 180 : 0 }}
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </motion.svg>
                </button>

                {toolCall.name === "run_python" && (
                  <Dropdown>
                    <DropdownTrigger>
                      <button className="cursor-pointer ml-2 px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors flex items-center gap-1">
                        <FaSave /> Save
                      </button>
                    </DropdownTrigger>
                    <DropdownMenu aria-label="Save options">
                      <DropdownItem
                        key="save-tool"
                        onClick={() =>
                          saveCodeMutation.mutate({
                            toolCall,
                            type: "tool",
                          })
                        }
                      >
                        Save as Tool
                      </DropdownItem>
                      <DropdownItem
                        key="save-workflow"
                        onClick={() =>
                          saveCodeMutation.mutate({
                            toolCall,
                            type: "workflow",
                          })
                        }
                      >
                        Save as Workflow
                      </DropdownItem>
                    </DropdownMenu>
                  </Dropdown>
                )}
              </div>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    className="overflow-hidden"
                  >
                    <div className="px-3 py-3 bg-white border-t border-gray-200">
                      <div className="text-xs">
                        <span className="font-semibold text-gray-600">
                          Arguments:
                        </span>
                        <div className="mt-2 space-y-3">
                          {Object.entries(filteredArgs).map(([key, val]) => (
                            <div key={key} className="space-y-1">
                              {key !== "code" && (
                                <span className="text-[10px] uppercase font-bold text-gray-400 tracking-tight">
                                  {key}
                                </span>
                              )}
                              
                              {key === "code" ? (
                                <CodeBlock
                                  language="python"
                                  code={val as string}
                                  className="rounded-lg shadow-sm border border-purple-100"
                                />
                              ) : Array.isArray(val) ? (
                                <div className="flex flex-wrap gap-1.5 mt-1">
                                  {val.map((item, i) => (
                                    <div key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-[10px] font-mono border border-gray-200 shadow-sm">
                                      {typeof item === "object" ? JSON.stringify(item) : String(item)}
                                    </div>
                                  ))}
                                </div>
                              ) : typeof val === "object" && val !== null ? (
                                <div className="bg-gray-50/50 p-2 rounded-lg border border-gray-100 space-y-1">
                                  {Object.entries(val).map(([k, v]) => (
                                    <div key={k} className="flex gap-2 text-[11px] leading-tight">
                                      <span className="text-gray-400 font-semibold whitespace-nowrap min-w-[60px]">{k}:</span>
                                      <span className="text-gray-700 font-mono break-all">{typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="bg-gray-50/80 p-2 rounded-lg text-[11px] text-gray-700 font-medium border border-gray-100 break-words">
                                  {String(val)}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    );
  };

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

  const renderAiMessage = () => {
    const content = cleanContent;

    if (
      msg.isStreaming &&
      !msg.content &&
      !msg.isAnalyzing &&
      reasoning &&
      !msg.tool_calls?.length
    ) {
      return (
        <div className="space-y-3">
          {renderAssistantMeta()}
          <StreamingBubblePlaceholder />
        </div>
      );
    }

    if (
      msg.isStreaming &&
      !msg.content &&
      !msg.isAnalyzing &&
      !msg.tool_calls?.length
    ) {
      return <ThinkingIndicator />;
    }

    if (msg.isAnalyzing) {
      if (!content && !msg.tool_calls?.length) {
        return <ThinkingIndicator />;
      }

      return (
        <div className="space-y-3">
          {renderAssistantMeta()}
          {content && <MarkdownRenderer>{content}</MarkdownRenderer>}
          {renderToolCalls(msg.tool_calls)}
        </div>
      );
    }

    if (msg.isStreaming) {
      return (
        <div className="space-y-3">
          {renderAssistantMeta()}
          {content && (
            <div>
              <MarkdownRenderer>{content}</MarkdownRenderer>
              {!msg.tool_calls?.length && <StreamingCursor />}
            </div>
          )}
          {renderToolCalls(msg.tool_calls)}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {renderAssistantMeta()}
        {content && <MarkdownRenderer>{content}</MarkdownRenderer>}
        {renderToolCalls(msg.tool_calls)}
      </div>
    );
  };

  const renderToolMessage = () => {
    const rawContent = typeof msg.content === "string"
      ? msg.content
      : JSON.stringify(msg.content);

    return (
      <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-emerald-100 bg-emerald-50">
          <FaCheckCircle className="text-emerald-500 flex-shrink-0" size={11} />
          <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide truncate">
            {msg.name || "Tool Result"}
          </span>
        </div>
        <div className="px-3 py-2">
          <CollapsibleJSON content={rawContent} maxLines={6} />
        </div>
      </div>
    );
  };

  const renderMessageContent = () => {
    switch (msg.type) {
      case "ai":
        return renderAiMessage();
      case "tool":
        return renderToolMessage();
      case "human":
      default:
        return (
          <div className="space-y-3">
            {msg.content && <MarkdownRenderer>{msg.content}</MarkdownRenderer>}
            {renderToolCalls(msg.tool_calls)}
          </div>
        );
    }
  };

  const getTimestamp = () => {
    const createdAt = msg.additional_kwargs?.created_at;
    if (!createdAt) return "";
    const date = new Date(createdAt);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };


  if (!msg.content && !(msg.isStreaming || msg.isAnalyzing || msg.tool_calls?.length || msg.reasoning)) {
    return null;
  }

  return (
    <div
      className={`flex items-start gap-2
        ${msg.type === "human" ? "justify-end pr-6" : "justify-start"}
        ${msg.type === "tool" ? "animate-in fade-in slide-in-from-bottom-2 duration-400" : ""}
      `}
    >
      {(msg.type === "ai" || msg.type === "tool") && (
        <img
          src="/logo.png"
          alt="AI"
          className="w-6 h-6 rounded-full object-cover flex-shrink-0 mt-1"
        />
      )}
      <div
        className={`relative space-y-1 p-3 sm:p-4 pr-16 rounded-2xl text-sm shadow leading-snug break-words
        w-fit max-w-2xl min-w-[9rem]
        ${msg.additional_kwargs?.isError
            ? "bg-red-50 text-red-800 border border-red-200"
            : msg.type === "human"
              ? "bg-blue-50 text-gray-900 rounded-br-none"
              : msg.type === "tool"
                ? "bg-white/80 text-gray-900 rounded-bl-none border border-emerald-100 shadow-sm"
                : "bg-gray-100 text-gray-900 rounded-bl-none"
          }`}
      >
        {renderMessageContent()}
        <span className="absolute bottom-1 right-3 text-[11px] text-gray-500 whitespace-nowrap">
          {getTimestamp()}
        </span>
      </div>
    </div>
  );
});

MessageWithTools.displayName = "MessageWithTools";

export default MessageWithTools;
