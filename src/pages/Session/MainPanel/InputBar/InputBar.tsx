import { Textarea, addToast } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/utils/queryKeys";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useStorageStatus } from "@/hooks/useStorageStatus";
import { guardPrompt } from "@/utils/promptGuard";
import { usePublicConfig } from "../../../../hooks/usePublicConfig";
import { useSSE } from "../../../../hooks/useSSE";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import type { PaginatedToolResponse, TaskDetails } from "../../../../types/api.types";
import { ACTIVE_TASK_STATUSES } from "../../../../constants/taskStatus";
import { useSessionControls } from "../../context/SessionContext";
import { useSuggestions } from "../../hooks/useSuggestions";
import { BehindThePromptToggle } from "./components/BehindThePromptToggle";
import { InputBarActions } from "./components/InputBarActions";
import { SuggestionsPopups } from "./components/SuggestionsPopups";
import { config } from "@/config/config";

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
    cancelStream,
  } = useSessionControls();

  const isProduction = config.appEnv === "production";

  useEffect(() => {
    if (isProduction && showToolCalls) {
      setShowToolCalls(false);
    }
  }, [isProduction, showToolCalls, setShowToolCalls]);

  const { data: publicConfig } = usePublicConfig();
  const maxChars = publicConfig?.max_input_chars || 16000;

  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const guardResult = useMemo(() => {
    const result = guardPrompt(text);
    return result;
  }, [text]);
  const { streamStatus } = useSSE();
  const { data: tasks = [] } = useSessionTasks(sessionId);
  const { isAuthenticated } = useAuth();

  const { storageFull } = useStorageStatus(isAuthenticated);

  const quotaNotifiedRef = useRef(false);
  useEffect(() => {
    if (!isAuthenticated) {
      quotaNotifiedRef.current = false;
      return;
    }

    if (!storageFull) {
      quotaNotifiedRef.current = false;
      return;
    }

    if (storageFull && !quotaNotifiedRef.current) {
      quotaNotifiedRef.current = true;
      addToast({
        title: "Storage quota exceeded",
        description:
          "Your storage is full. Delete some files to continue uploading or processing.",
        color: "warning",
      });
    }
  }, [storageFull, isAuthenticated]);

  const { data: uploadedFiles = [] } = useQuery<SessionFile[]>({
    queryKey: queryKeys.allFiles(sessionId!),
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
      const res = await api.get<PaginatedToolResponse>("/dev/tool", {
        params: { type: "tool" },
      });
      return res.data;
    },
  });

  const { data: workflowsData } = useQuery<PaginatedToolResponse>({
    queryKey: ["workflow-tools", "all"],
    queryFn: async () => {
      const res = await api.get<PaginatedToolResponse>("/dev/tool", {
        params: { type: "workflow" },
      });
      return res.data;
    },
  });

  const tools = useMemo(() => toolsData?.items.map((t) => t.name) || [], [toolsData]);
  const workflows = useMemo(
    () => workflowsData?.items.map((w) => w.name) || [],
    [workflowsData]
  );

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
    () => tasks.filter((t: TaskDetails) => ACTIVE_TASK_STATUSES.has(t.status as any)),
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

    /* 
    if (guardResult.action === "block") {
      addToast({
        title: "Prompt blocked",
        description:
          guardResult.message ||
          "This prompt was blocked because it appears to contain instruction-override content, encoded text, or random character sequences.",
        color: "danger",
      });
      return;
    }
    */

    if (storageFull) {
      addToast({
        title: "Storage quota exceeded",
        description:
          "Your storage is full. Delete some files to continue uploading or processing.",
        color: "warning",
      });
      return;
    }

    /*
    if (guardResult.action === "warn") {
      addToast({
        title: "Prompt warning",
        description:
          guardResult.message ||
          "This prompt looks unusual, but it can still be submitted.",
        color: "warning",
      });
    }
    */

    onSend(text);
    setText("");
  }, [text, onSend, storageFull, guardResult]);

  const disableSendButton = useMemo(
    () =>
      storageFull ||
      isLoading ||
      isStreaming ||
      (streamStatus === "disconnected" && !!sessionId) ||
      (!text && !hasActiveTasks),
    [storageFull, isLoading, isStreaming, streamStatus, sessionId, text, hasActiveTasks]
  );

  const disableInputBar = useMemo(
    () => storageFull || isLoading || isStreaming || hasActiveTasks,
    [storageFull, isLoading, isStreaming, hasActiveTasks]
  );

  const onKeyDown: React.KeyboardEventHandler<HTMLElement> = (e) => {
    const handled = handleSuggestionKeyDown(e as any);
    if (handled) return;

    if (e.key === "Enter" && !(e as any).shiftKey) {
      e.preventDefault();
      if (!disableSendButton) {
        handleSendClick();
      }
    }
  };

  const isMultiLine = useMemo(
    () => text.includes("\n") || text.length > 120,
    [text]
  );

  return (
    <div
      className={`w-full sticky bottom-0 z-20 bg-white border-t border-gray-200 ${
        !isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
      }`}
    >
      <div className="w-full p-4 border-gray-300 bg-white relative">
        {isAuthenticated && storageFull && (
          <div className="mb-2 rounded-xl border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm text-yellow-900">
            Storage quota exceeded. Delete some files to continue uploading or processing.
          </div>
        )}

        {isAuthenticated && !storageFull && guardResult.action !== "allow" && text.trim() && (
          <div
            className={`mb-2 rounded-xl px-3 py-2 text-sm ${
              guardResult.action === "block"
                ? "border border-red-300 bg-red-50 text-red-900"
                : "border border-yellow-300 bg-yellow-50 text-yellow-900"
            }`}
          >
            {guardResult.message}
          </div>
        )}

        <div
          className={`border border-gray-200 shadow-sm rounded-2xl p-2 flex ${
            isMultiLine ? "flex-col gap-1" : "flex-row items-center gap-2"
          }`}
        >
          {!isMultiLine && !isProduction && (
            <BehindThePromptToggle
              showToolCalls={showToolCalls}
              setShowToolCalls={setShowToolCalls}
            />
          )}

          <div className="flex-1 min-w-0">
            <Textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={onKeyDown}
              autoFocus
              minRows={1}
              maxRows={10}
              maxLength={maxChars}
              placeholder={`Enter your prompt ${
                !!sessionId ? "(type 'file:', 'workflow:' or 'tool:' to search)" : ""
              }`}
              isDisabled={disableInputBar}
              className="w-full"
              classNames={{
                input: "resize-none",
                inputWrapper: `bg-transparent shadow-none border-none min-h-unit-8 ${
                  isMultiLine ? "mb-1" : ""
                }`,
              }}
            />
          </div>

          {isMultiLine ? (
            <div className="flex items-center justify-between px-1 pb-1">
              {!isProduction && (
                <BehindThePromptToggle
                  showToolCalls={showToolCalls}
                  setShowToolCalls={setShowToolCalls}
                />
              )}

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
          ) : (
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
          )}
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
            <span
              className={`text-[10px] font-mono font-bold ${
                text.length > maxChars - 1000 ? "text-red-500" : "text-gray-400"
              }`}
            >
              {text.length.toLocaleString()} / {maxChars.toLocaleString()} characters
            </span>
          )}
          <p className="flex-1 text-center text-xs text-[#2C798C]">
            GriidAi can make mistakes. Consider checking important information.
          </p>
        </div>
      </div>
    </div>
  );
});

InputBar.displayName = "InputBar";

export default InputBar;
