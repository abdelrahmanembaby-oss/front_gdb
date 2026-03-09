import { Textarea } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useCallback, useMemo, useRef, useState } from "react";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { usePublicConfig } from "../../../../hooks/usePublicConfig";
import { useSSE } from "../../../../hooks/useSSE";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import type { PaginatedToolResponse, TaskDetails } from "../../../../types/api.types";
import { ACTIVE_TASK_STATUSES } from "../../../../constants/taskStatus";
import { useSession } from "../../context/SessionContext";
import { useSuggestions } from "../../hooks/useSuggestions";
import { BehindThePromptToggle } from "./components/BehindThePromptToggle";
import { InputBarActions } from "./components/InputBarActions";
import { SuggestionsPopups } from "./components/SuggestionsPopups";

export interface SessionFile {
  name: string;
  url: string;
}

const InputBar = React.memo(() => {
  const { 
    sessionId, 
    showToolCalls, 
    setShowToolCalls, 
    isStreaming, 
    isLoading, 
    handleSendMessage: onSend, 
    cancelStream 
  } = useSession();
  
  const { data: publicConfig } = usePublicConfig();
  const maxChars = publicConfig?.max_input_chars || 16000;

  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { streamStatus } = useSSE();
  const { data: tasks = [] } = useSessionTasks(sessionId);
  const { isAuthenticated } = useAuth();

  // Queries for suggestions data
  const { data: uploadedFiles = [] } = useQuery<SessionFile[]>({
    queryKey: ["allFiles", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", { params: { session_id: sessionId } });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const { data: toolsData } = useQuery<PaginatedToolResponse>({
    queryKey: ["tools", "all"],
    queryFn: async () => {
      const res = await api.get<PaginatedToolResponse>("/dev/tool", { params: { type: "tool" } });
      return res.data;
    },
  });

  const { data: workflowsData } = useQuery<PaginatedToolResponse>({
    queryKey: ["workflow-tools", "all"],
    queryFn: async () => {
      const res = await api.get<PaginatedToolResponse>("/dev/tool", { params: { type: "workflow" } });
      return res.data;
    },
  });

  const tools = useMemo(() => toolsData?.items.map((t) => t.name) || [], [toolsData]);
  const workflows = useMemo(() => workflowsData?.items.map((w) => w.name) || [], [workflowsData]);

  // Suggestions Logic Hook
  const {
    fileSuggestions,
    workflowSuggestions,
    toolSuggestions,
    showFileSuggestions,
    showWorkflowSuggestions,
    showToolSuggestions,
    fileSelectedIndex,
    workflowSelectedIndex,
    toolSelectedIndex,
    setShowFileSuggestions,
    setShowWorkflowSuggestions,
    setShowToolSuggestions,
    handleInputChange,
    handleSuggestionSelect,
    handleKeyDown: handleSuggestionKeyDown,
    getFileIcon,
  } = useSuggestions({
    uploadedFiles,
    workflows,
    tools,
    text,
    setText,
    textareaRef,
  });

  const activeTasks = useMemo(
    () => tasks.filter((t: TaskDetails) => ACTIVE_TASK_STATUSES.has(t.status)),
    [tasks]
  );
  const hasActiveTasks = activeTasks?.length > 0;

  const stopTasksMutation = useMutation({
    mutationFn: async () => {
      if (!sessionId) return;
      await api.post(`/tasks/stop`, null, { params: { session_id: sessionId } });
    },
  });

  const handleSendClick = useCallback(() => {
    if (!text.trim()) return;
    onSend(text);
    setText("");
  }, [text, onSend]);

  const disableSendButton = useMemo(
    () =>
      isLoading ||
      isStreaming ||
      (streamStatus === "disconnected" && !!sessionId) ||
      (!text && !hasActiveTasks),
    [isLoading, isStreaming, streamStatus, sessionId, text, hasActiveTasks]
  );

  const disableInputBar = useMemo(
    () => isLoading || isStreaming || hasActiveTasks,
    [isLoading, isStreaming, hasActiveTasks]
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Handle suggestions first
    const handled = handleSuggestionKeyDown(e);
    if (handled) return;

    // Handle send on Enter
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!disableSendButton) {
        handleSendClick();
      }
    }
  };

  return (
    <div
      className={`w-full sticky bottom-0 z-20 bg-white border-t border-gray-200 ${
        !isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
      }`}
    >
      <div className="w-full p-4 border-gray-300 bg-white relative">
        <div className="border border-gray-200 shadow-sm rounded-2xl p-2 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <BehindThePromptToggle 
            showToolCalls={showToolCalls} 
            setShowToolCalls={setShowToolCalls} 
          />

          <Textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={onKeyDown}
            autoFocus
            minRows={1}
            maxLength={maxChars}
            placeholder={`Enter your prompt ${
              !!sessionId ? "(type 'file:', 'workflow:' or 'tool:' to search)" : ""
            }`}
            isDisabled={disableInputBar}
            className="w-full sm:flex-1 sm:min-w-0"
          />

          <InputBarActions 
            isStreaming={isStreaming}
            hasActiveTasks={hasActiveTasks}
            stopTasksPending={stopTasksMutation.isPending}
            disableSendButton={disableSendButton}
            onSend={handleSendClick}
            onStop={() => {
              if (isStreaming) cancelStream();
              if (hasActiveTasks) stopTasksMutation.mutate();
            }}
          />
        </div>

        <SuggestionsPopups 
          showFileSuggestions={showFileSuggestions}
          fileSuggestions={fileSuggestions}
          fileSelectedIndex={fileSelectedIndex}
          showWorkflowSuggestions={showWorkflowSuggestions}
          workflowSuggestions={workflowSuggestions}
          workflowSelectedIndex={workflowSelectedIndex}
          showToolSuggestions={showToolSuggestions}
          toolSuggestions={toolSuggestions}
          toolSelectedIndex={toolSelectedIndex}
          handleSuggestionSelect={handleSuggestionSelect}
          setShowFileSuggestions={setShowFileSuggestions}
          setShowWorkflowSuggestions={setShowWorkflowSuggestions} 
          setShowToolSuggestions={setShowToolSuggestions}
          getFileIcon={getFileIcon}
        />

        <div className="flex justify-between items-center mt-2 px-1">
          {text.length > 100 && (
            <span className={`text-[10px] font-mono font-bold ${
              text.length > (maxChars - 1000) ? "text-red-500" : "text-gray-400"
            }`}>
              {text.length.toLocaleString()} / {maxChars.toLocaleString()} characters
            </span>
          )}
          <p className="flex-1 text-center text-xs text-[#2C798C]">
            GriidAI can make mistakes. Consider checking important information.
          </p>
        </div>
      </div>
    </div>
  );
});

InputBar.displayName = "InputBar";

export default InputBar;
