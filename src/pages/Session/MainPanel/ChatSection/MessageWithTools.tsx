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
  Popover,
  PopoverContent,
  PopoverTrigger,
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
import type { Message, ToolCall, SubagentState } from "../../../../types/chat.types";
import SubagentProgress from "../../../../components/SubagentProgress";
import { toolCallArgsToHide } from "../../../../utils/data";
import formatJSON from "../../../../utils/formatJSON";

type MessageWithToolsProps = {
  msg: Message;
  showModelBadge?: boolean;
  showToolCalls?: boolean;
};

const MessageWithTools = React.memo(({
  msg,
  showModelBadge = false,
  showToolCalls = true,
}: MessageWithToolsProps) => {
  const [expandedToolCalls, setExpandedToolCalls] = useState<Set<string>>(
    new Set()
  );
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const [routingOpen, setRoutingOpen] = useState(false);

  const cleanContent = typeof msg.content === "string" ? msg.content : "";
  const reasoning = msg.reasoning || null;
  const phase = msg.phase || (msg.isAnalyzing ? "tool_running" : msg.reasoning && !cleanContent ? "reasoning" : msg.isStreaming ? "streaming" : "done");
  const hasVisibleToolCalls = showToolCalls && !!msg.tool_calls?.length;
  const routingCategory =
    msg.routing_category || msg.additional_kwargs?.routing_category || null;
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
    if (!showToolCalls) return null;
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
          const isSubagentTool = toolCall.name === "find_external_geodata";

          const badgeClasses = isPythonTool
            ? "bg-purple-100 text-purple-800 border border-purple-200"
            : isSubagentTool
            ? "bg-indigo-100 text-indigo-800 border border-indigo-200"
            : "bg-blue-100 text-blue-800 border border-blue-200";

          const headerBgClass = isPythonTool
            ? "bg-purple-50"
            : isSubagentTool
            ? "bg-indigo-50"
            : "bg-gray-50";

          const borderClass = isPythonTool
            ? "border-purple-200"
            : isSubagentTool
            ? "border-indigo-200"
            : "border-gray-200";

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
                    {isPythonTool ? "🐍" : isSubagentTool ? "🤖" : "🔧"}{" "}
                    {isPythonTool ? "Python" : isSubagentTool ? "Data Research Agent" : `Tool - ${toolCall.name}`}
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

              {/* Subagent live progress — shown when find_external_geodata is running */}
              {isSubagentTool && toolCall.subagentState && (
                <SubagentProgress state={toolCall.subagentState} />
              )}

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
          <Popover
            isOpen={routingOpen}
            onOpenChange={setRoutingOpen}
            placement="bottom-end"
            showArrow
          >
            <PopoverTrigger>
              <button
                type="button"
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold tracking-wide border transition-colors ${
                  routingReasoning
                    ? "bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-200"
                    : "bg-amber-100 text-amber-800 border-amber-200"
                }`}
                aria-label={routingReasoning ? "Show model routing details" : "Selected model"}
                disabled={!routingReasoning}
              >
                {routingReasoning && <LuBrainCircuit size={12} />}
                <span>{selectedModel}{routingCategory && ` • ${routingCategory.replace(/_/g, ' ')}`}</span>
              </button>
            </PopoverTrigger>
            {routingReasoning && (
              <PopoverContent className="max-w-xs p-3">
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Model Routing
                  </div>
                  <div className="text-[11px] font-semibold text-slate-800">
                    {selectedModel} {routingCategory && `(${routingCategory.replace(/_/g, ' ')})`}
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                    {routingReasoning}
                  </p>
                </div>
              </PopoverContent>
            )}
          </Popover>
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

    if (phase === "reasoning" && !msg.content && !hasVisibleToolCalls) {
      return (
        <div className="space-y-3">
          {renderAssistantMeta()}
          <StreamingBubblePlaceholder />
        </div>
      );
    }

    if (
      phase === "thinking" &&
      !msg.content &&
      !hasVisibleToolCalls
    ) {
      return <ThinkingIndicator />;
    }

    if (phase === "tool_running") {
      if (!content && !hasVisibleToolCalls) {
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

    if (phase === "streaming") {
      return (
        <div className="space-y-3">
          {renderAssistantMeta()}
          {content && (
            <div>
              <MarkdownRenderer>{content}</MarkdownRenderer>
              {!hasVisibleToolCalls && <StreamingCursor />}
            </div>
          )}
          {renderToolCalls(msg.tool_calls)}
          {!content && hasVisibleToolCalls && <StreamingBubblePlaceholder />}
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
    if (!showToolCalls) return null;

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

  if (msg.type === "tool" && !showToolCalls) {
    return null;
  }


  if (!msg.content && !(phase === "thinking" || phase === "tool_running" || phase === "streaming" || hasVisibleToolCalls || msg.reasoning)) {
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
