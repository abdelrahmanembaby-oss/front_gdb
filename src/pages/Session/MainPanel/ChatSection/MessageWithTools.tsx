import {
  addToast,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import React, { useCallback, useState } from "react";
import { FaSave } from "react-icons/fa";
import api from "../../../../axios/Axios";
import BrandLoading from "../../../../components/BrandLoading";
import { CodeBlock } from "../../../../components/CodeBlock";
import { MarkdownRenderer } from "../../../../components/MarkdownRenderer";
import ThreeDotsLoading from "../../../../components/ThreeDotsLoading";
import type { Message, ToolCall } from "../../../../types/chat.types";
import { toolCallArgsToHide } from "../../../../utils/data";
import formatJSON from "../../../../utils/formatJSON";

type MessageWithToolsProps = {
  msg: Message;
};

const MessageWithTools = React.memo(({ msg }: MessageWithToolsProps) => {
  const [expandedToolCalls, setExpandedToolCalls] = useState<Set<string>>(
    new Set()
  );

  const isTemporaryWarning = msg.additional_kwargs?.is_temporary_warning;

  const appendTemporaryWarning = (content?: string) => {
    if (!isTemporaryWarning || !content) return content;
    return `${content}\n\n<span style="color: red;">⚠️ Temporary files are deleted every day at midnight (US/Eastern). If needed, make them permanent to avoid losing files.</span>`;
  };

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
                  <svg
                    className={`w-4 h-4 transition-transform ${isExpanded ? "rotate-180" : ""
                      }`}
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
                  </svg>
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

              {isExpanded && (
                <div className="px-3 py-2 bg-white border-t border-gray-200">
                  <div className="text-xs">
                    <span className="font-semibold text-gray-600">
                      Arguments:
                    </span>
                    <div className="mt-1 space-y-2">
                      {Object.entries(filteredArgs).map(([key, val]) => (
                        <div key={key}>
                          <strong>{key}:</strong>
                          {key === "code" ? (
                            <CodeBlock
                              language="python"
                              code={val as string}
                              className="mt-1 rounded"
                            />
                          ) : (
                            <pre className="bg-gray-50 p-2 rounded mt-1 overflow-x-auto text-xs">
                              {Array.isArray(val)
                                ? formatJSON(val)
                                : String(val)}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderAiMessage = () => {
    if (
      msg.isStreaming &&
      !msg.content &&
      !msg.isAnalyzing &&
      !msg.tool_calls?.length
    ) {
      return <ThreeDotsLoading />;
    }

    if (msg.isAnalyzing) {
      return (
        <div className="space-y-3">
          {msg.content && <MarkdownRenderer>{appendTemporaryWarning(msg.content)}</MarkdownRenderer>}
          <div className="flex items-center gap-2">
            <div className="w-12 h-12">
              <BrandLoading />
            </div>
          </div>
          {renderToolCalls(msg.tool_calls)}
        </div>
      );
    }

    if (msg.isStreaming) {
      return (
        <div className="space-y-3">
          {msg.content && <MarkdownRenderer>{appendTemporaryWarning(msg.content)}</MarkdownRenderer>}
          {renderToolCalls(msg.tool_calls)}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {msg.content && <MarkdownRenderer>{appendTemporaryWarning(msg.content)}</MarkdownRenderer>}
        {renderToolCalls(msg.tool_calls)}
      </div>
    );
  };

  const renderToolMessage = () => {
    return (
      <div className="border-l-4 border-green-400 bg-green-50 p-3 rounded">
        <div className="flex items-center gap-2 mb-2">
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
            ⚙️ {msg.name || "Tool Response"}
          </span>
        </div>
        <div className="mb-2 text-xs">
          <pre className="bg-white p-2 rounded border text-xs overflow-x-auto whitespace-pre-wrap max-w-full">
            {typeof msg.content === "string"
              ? (() => {
                try {
                  return JSON.stringify(JSON.parse(msg.content), null, 2);
                } catch {
                  return msg.content;
                }
              })()
              : JSON.stringify(msg.content, null, 2)}
          </pre>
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
            {msg.content && <MarkdownRenderer>{appendTemporaryWarning(msg.content)}</MarkdownRenderer>}
            {renderToolCalls(msg.tool_calls)}
          </div>
        );
    }
  };

  const getTimestamp = () => {
    const createdAt = msg.additional_kwargs?.created_at;
    const date = createdAt ? new Date(createdAt) : new Date();
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };


  if (!msg.content && !(msg.isStreaming || msg.tool_calls?.length)) {
    return null;
  }

  return (
    <div
      className={`flex items-start gap-2 ${msg.type === "human" ? "justify-end pr-6" : "justify-start"
        }`}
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
                ? "bg-green-50 text-gray-900 rounded-bl-none"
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
