import { useState } from "react";
import { CodeBlock } from "../../../components/CodeBlock";
import { MarkdownRenderer } from "../../../components/MarkdownRenderer";
import ThreeDotsLoading from "../../../components/ThreeDotsLoading";
import type { Message, ToolCall } from "../../../types/Message";
import type { TaskDetails } from "../../../types/TaskDetails";
import { toolCallArgsToHide } from "../../../utils/data";
import formatJSON from "../../../utils/formatJSON";
import TaskInProgress from "./TaskInProgress";

type MessageWithToolsProps = {
  msg: Message;
  sessionTasks: TaskDetails[];
};

const MessageWithTools = ({ msg, sessionTasks }: MessageWithToolsProps) => {
  const [expandedToolCalls, setExpandedToolCalls] = useState<Set<string>>(
    new Set()
  );

  const toggleToolCall = (toolCallId: string) => {
    setExpandedToolCalls((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(toolCallId)) {
        newSet.delete(toolCallId);
      } else {
        newSet.add(toolCallId);
      }
      return newSet;
    });
  };

  const renderToolCalls = (toolCalls: ToolCall[]) => {
    if (!toolCalls || toolCalls.length === 0) return null;

    return (
      <div className="mt-3 space-y-2">
        {toolCalls.map((toolCall, index) => {
          const filteredArgs = Object.fromEntries(
            Object.entries(toolCall.args || {}).filter(
              ([key]) => !toolCallArgsToHide.includes(key)
            )
          );

          return (
            <div
              key={toolCall.id || index}
              className="border border-gray-200 rounded-lg overflow-hidden"
            >
              <button
                onClick={() => toggleToolCall(toolCall.id)}
                className="w-full px-3 py-2 bg-gray-50 hover:bg-gray-100 flex items-center justify-between text-left text-xs font-medium text-gray-700 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                    🔧 {toolCall.name}
                  </span>
                </div>
                <svg
                  className={`w-4 h-4 transition-transform ${expandedToolCalls.has(toolCall.id) ? "rotate-180" : ""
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

              {expandedToolCalls.has(toolCall.id) && (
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
                          ) : Array.isArray(val) ? (
                            <pre className="bg-gray-50 p-2 rounded mt-1 overflow-x-auto text-xs">
                              {formatJSON(val)}
                            </pre>
                          ) : (
                            <pre className="bg-gray-50 p-2 rounded mt-1 overflow-x-auto text-xs">
                              {String(val)}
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

  const renderMessageContent = (msg: Message) => {
    if (
      msg.type === "ai" &&
      msg.isStreaming &&
      !msg.content &&
      !msg.isAnalyzing &&
      (!msg.tool_calls || msg.tool_calls.length === 0)
    ) {
      return <ThreeDotsLoading />;
    }

    if (msg.type === "ai" && msg.isAnalyzing) {
      return (
        <div className="space-y-3">
          {msg.content && (
            <div className="relative">
              <MarkdownRenderer>{msg.content}</MarkdownRenderer>
            </div>
          )}
          <div className="flex items-center gap-2">
            <ThreeDotsLoading />
          </div>
          {renderToolCalls(msg.tool_calls || [])}
        </div>
      );
    }

    if (msg.type === "ai" && msg.isStreaming && msg.content) {
      return (
        <div className="space-y-3">
          <div className="relative">
            <MarkdownRenderer>{msg.content}</MarkdownRenderer>
          </div>
          {renderToolCalls(msg.tool_calls || [])}
        </div>
      );
    }

    if (msg.type === "tool") {
      // Find tasks for this tool response
      const tasksForThisTool = sessionTasks.filter(
        (task) => task.tool_call_id === msg.tool_call_id
      );
      console.log(msg.tool_call_id);

      return (
        <div className="border-l-4 border-green-400 bg-green-50 p-3 rounded">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
              ⚙️ {msg.name || "Tool Response"}
            </span>
          </div>
          <div className="mb-2 text-xs">
            <pre className="bg-white p-2 rounded border text-xs overflow-x-auto whitespace-pre-wrap">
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

          {/* Render any active tasks below the tool response */}
          {tasksForThisTool.map((task) => (
            <TaskInProgress key={task.task_id} task={task} />
          ))}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {<MarkdownRenderer>{msg.content}</MarkdownRenderer>}
        {renderToolCalls(msg.tool_calls || [])}
      </div>
    );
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
      className={`flex items-end ${msg.type === "human" ? "justify-end pr-6" : "justify-start"
        }`}
    >
      <div
        className={`relative space-y-1 p-3 sm:p-4 pr-16 rounded-2xl text-sm shadow leading-snug
        max-w-full sm:max-w-[85%] min-w-[9rem]
        ${msg.isError
            ? "bg-red-50 text-red-800 border border-red-200"
            : msg.type === "human"
              ? "bg-blue-50 text-gray-900 rounded-br-none"
              : msg.type === "tool"
                ? "bg-green-50 text-gray-900 rounded-bl-none"
                : "bg-gray-100 text-gray-900 rounded-bl-none"
          }`}
      >
        {renderMessageContent(msg)}
        <span className="absolute bottom-1 right-3 text-[11px] text-gray-500 whitespace-nowrap">
          {getTimestamp(msg)}
        </span>
      </div>
    </div>
  );
};

export default MessageWithTools;
