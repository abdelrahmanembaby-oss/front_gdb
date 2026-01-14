import { Button, Textarea } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import { FaStop } from "react-icons/fa";
import { FiSend } from "react-icons/fi";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useSSE } from "../../../../hooks/useSSE";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import { selectIsUploading } from "../../../../redux/slices/sessionSlice";
import type { PaginatedToolResponse, TaskDetails } from "../../../../types/api.types";
import { getBasename } from "../../../../utils/files";
import { ACTIVE_TASK_STATUSES } from "../../../../constants/taskStatus";
import { SearchResultsPopup } from "./Search/SearchResultsPopup";

export interface SessionFile {
  name: string;
  url: string;
}

interface InputBarProps {
  showToolCalls: boolean;
  setShowToolCalls: React.Dispatch<React.SetStateAction<boolean>>;
  isStreaming: boolean;
  isLoading: boolean;
  onSend: (text: string) => void;
  cancelStream: () => void;
}

const InputBar = React.memo<InputBarProps>(({
  showToolCalls,
  setShowToolCalls,
  isStreaming,
  isLoading,
  onSend,
  cancelStream,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const [text, setText] = useState("");
  const [fileSuggestions, setFileSuggestions] = useState<string[]>([]);
  const [workflowSuggestions, setWorkflowSuggestions] = useState<string[]>([]);
  const [toolSuggestions, setToolSuggestions] = useState<string[]>([]);

  const [showFileSuggestions, setShowFileSuggestions] = useState(false);
  const [showWorkflowSuggestions, setShowWorkflowSuggestions] = useState(false);
  const [showToolSuggestions, setShowToolSuggestions] = useState(false);

  const [fileSelectedIndex, setFileSelectedIndex] = useState(0);
  const [workflowSelectedIndex, setWorkflowSelectedIndex] = useState(0);
  const [toolSelectedIndex, setToolSelectedIndex] = useState(0);

  const isUploading = useSelector(selectIsUploading);
  const { streamStatus } = useSSE();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { data: tasks = [] } = useSessionTasks(sessionId);
  const { isAuthenticated } = useAuth();

  const { data: uploadedFiles = [] } = useQuery<SessionFile[]>({
    queryKey: ["allFiles", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId },
      });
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
  const workflows = useMemo(() => workflowsData?.items.map((w) => w.name) || [], [workflowsData]);

  const activeTasks = useMemo(
    () => tasks.filter((t: TaskDetails) => ACTIVE_TASK_STATUSES.has(t.status)),
    [tasks]
  );
  const hasActiveTasks = activeTasks?.length > 0;

  const stopTasksMutation = useMutation({
    mutationFn: async () => {
      if (!sessionId) return;
      const { data } = await api.post(`/tasks/stop`, null, {
        params: { session_id: sessionId },
      });
      return data;
    },
    onError: (err) => {
      console.error("Failed to stop tasks:", err);
    },
  });

  const disableSendButton = useMemo(
    () =>
      isLoading ||
      isUploading ||
      isStreaming ||
      (streamStatus === "disconnected" && !!sessionId) ||
      (!text && !hasActiveTasks),
    [isLoading, isUploading, isStreaming, streamStatus, sessionId, text, hasActiveTasks]
  );

  const disableInputBar = useMemo(
    () => isLoading || isUploading || isStreaming || hasActiveTasks,
    [isLoading, isUploading, isStreaming, hasActiveTasks]
  );

  const getFileIcon = useCallback((filename: string) => {
    const ext = getBasename(filename)?.toLowerCase();
    const colors: Record<string, string> = {
      pdf: "text-red-500",
      doc: "text-blue-500",
      docx: "text-blue-500",
      xls: "text-green-500",
      xlsx: "text-green-500",
      txt: "text-gray-500",
      csv: "text-orange-500",
      json: "text-yellow-500",
      png: "text-purple-500",
      jpg: "text-purple-500",
      jpeg: "text-purple-500",
    };
    return colors[ext] || "text-gray-400";
  }, []);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setText(value);

    const fileMatch = value.match(/\b(file):\s*(\S*)$/i);
    const workflowMatch = value.match(/\b(workflow):\s*(\S*)$/i);
    const toolMatch = value.match(/\b(tool):\s*(\S*)$/i);

    if (fileMatch) {
      const query = fileMatch[2].toLowerCase();
      const filtered = uploadedFiles
        .map((f) => f.name)
        .filter((name) => name.toLowerCase().includes(query));
      setFileSuggestions(filtered);
      setShowFileSuggestions(filtered.length > 0);
    } else {
      setShowFileSuggestions(false);
    }

    if (workflowMatch) {
      const query = workflowMatch[2].toLowerCase();
      const filtered = workflows.filter((wf) =>
        wf.toLowerCase().includes(query)
      );
      setWorkflowSuggestions(filtered);
      setShowWorkflowSuggestions(filtered.length > 0);
    } else {
      setShowWorkflowSuggestions(false);
    }

    if (toolMatch) {
      const query = toolMatch[2].toLowerCase();
      const filtered = tools.filter((t) => t.toLowerCase().includes(query));
      setToolSuggestions(filtered);
      setShowToolSuggestions(filtered.length > 0);
    } else {
      setShowToolSuggestions(false);
    }
  }, [uploadedFiles, workflows, tools]);

  const handleSuggestionSelect = useCallback((
    item: string,
    type: "file" | "workflow" | "tool"
  ) => {
    const regex = new RegExp(`\\b(${type}):\\s*\\S*$`, "i");
    const newText = text.replace(regex, `${type}:${item} `);
    setText(newText);

    if (type === "file") setShowFileSuggestions(false);
    else if (type === "workflow") setShowWorkflowSuggestions(false);
    else setShowToolSuggestions(false);

    textareaRef.current?.focus();
  }, [text]);

  const handleSendClick = useCallback(() => {
    if (!text.trim()) return;
    onSend(text);
    setText("");
  }, [text, onSend]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    const isFileSuggestionsActive =
      showFileSuggestions && fileSuggestions.length > 0;
    const isWorkflowSuggestionsActive =
      showWorkflowSuggestions && workflowSuggestions.length > 0;
    const isToolSuggestionsActive =
      showToolSuggestions && toolSuggestions.length > 0;

    const activeSuggestions = isFileSuggestionsActive
      ? fileSuggestions
      : isWorkflowSuggestionsActive
        ? workflowSuggestions
        : toolSuggestions;

    const selectedIndex = isFileSuggestionsActive
      ? fileSelectedIndex
      : isWorkflowSuggestionsActive
        ? workflowSelectedIndex
        : toolSelectedIndex;

    const setSelectedIndex = isFileSuggestionsActive
      ? setFileSelectedIndex
      : isWorkflowSuggestionsActive
        ? setWorkflowSelectedIndex
        : setToolSelectedIndex;

    if (
      isFileSuggestionsActive ||
      isWorkflowSuggestionsActive ||
      isToolSuggestionsActive
    ) {
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setSelectedIndex((prev) =>
            prev < activeSuggestions.length - 1 ? prev + 1 : prev
          );
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
          break;
        case "Tab":
          e.preventDefault();
          setSelectedIndex((prev) =>
            prev < activeSuggestions.length - 1 ? prev + 1 : 0
          );
          break;
        case "Enter":
          e.preventDefault();
          const type = isFileSuggestionsActive
            ? "file"
            : isWorkflowSuggestionsActive
              ? "workflow"
              : "tool";
          handleSuggestionSelect(activeSuggestions[selectedIndex], type);
          break;
        case "Escape":
          e.preventDefault();
          setShowFileSuggestions(false);
          setShowWorkflowSuggestions(false);
          setShowToolSuggestions(false);
          break;
      }
    } else if (e.key === "Enter" && !e.shiftKey) {
      // ✅ Always prevent newline
      e.preventDefault();

      if (!disableSendButton) {
        handleSendClick();
      }
    }
  }, [
    showFileSuggestions,
    fileSuggestions,
    showWorkflowSuggestions,
    workflowSuggestions,
    showToolSuggestions,
    toolSuggestions,
    fileSelectedIndex,
    workflowSelectedIndex,
    toolSelectedIndex,
    handleSuggestionSelect,
    disableSendButton,
    handleSendClick,
  ]);

  return (
    <div
      className={`w-full sticky bottom-0 z-20 bg-white border-t border-gray-200 ${!isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
        }`}
    >
      <div className="w-full p-4 border-gray-300 bg-white relative">
        <div className="border border-gray-200 shadow-sm rounded-2xl p-2 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setShowToolCalls(!showToolCalls)}
            className={`cursor-pointer flex items-center gap-2 rounded-full border p-3 text-xs whitespace-nowrap transition-all w-full sm:w-auto justify-center sm:justify-start ${showToolCalls
                ? "border-orange-200 text-gray-700 bg-orange-50 shadow-sm"
                : "border-gray-200 text-gray-500 bg-transparent hover:border-gray-300 hover:bg-gray-50"
              }`}
          >
            <div
              className={`h-2 w-2 rounded-full transition-all ${showToolCalls ? "bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.5)]" : "bg-gray-300"
                }`}
            />
            Behind the Prompt
          </button>

          <Textarea
            ref={textareaRef}
            value={text}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            autoFocus
            minRows={1}
            placeholder={`Enter your prompt ${!!sessionId
                ? "(type 'file:', 'workflow:' or 'tool:' to search)"
                : ""
              }`}
            isDisabled={disableInputBar}
            className="w-full sm:flex-1 sm:min-w-0"
          />

          {isStreaming || hasActiveTasks ? (
            <Button
              isDisabled={stopTasksMutation.isPending}
              onPress={() => {
                if (isStreaming) cancelStream();
                if (hasActiveTasks) stopTasksMutation.mutate();
              }}
              isIconOnly
              aria-label="Stop"
              color="default"
              className="self-end sm:self-auto"
            >
              {stopTasksMutation.isPending ? (
                <AiOutlineLoading3Quarters className="h-5 w-5 animate-spin" />
              ) : (
                <FaStop className="h-5 w-5" />
              )}
            </Button>
          ) : (
            <Button
              isDisabled={disableSendButton}
              onPress={handleSendClick}
              isIconOnly
              aria-label="Send"
              color="default"
              className="bg-[#2C798C] self-end sm:self-auto"
            >
              <FiSend className="text-white h-5 w-5" />
            </Button>
          )}
        </div>

        {/* Suggestions Popups */}
        {showFileSuggestions && fileSuggestions.length > 0 && (
          <SearchResultsPopup
            suggestions={fileSuggestions}
            selectedIndex={fileSelectedIndex}
            onSelect={(item) => handleSuggestionSelect(item, "file")}
            onClose={() => setShowFileSuggestions(false)}
            getItemIcon={getFileIcon}
          />
        )}

        {showWorkflowSuggestions && workflowSuggestions.length > 0 && (
          <SearchResultsPopup
            suggestions={workflowSuggestions}
            selectedIndex={workflowSelectedIndex}
            onSelect={(item) => handleSuggestionSelect(item, "workflow")}
            onClose={() => setShowWorkflowSuggestions(false)}
          />
        )}

        {showToolSuggestions && toolSuggestions.length > 0 && (
          <SearchResultsPopup
            suggestions={toolSuggestions}
            selectedIndex={toolSelectedIndex}
            onSelect={(item) => handleSuggestionSelect(item, "tool")}
            onClose={() => setShowToolSuggestions(false)}
          />
        )}
        <p className="mt-2 w-fit mx-auto text-xs text-[#2C798C]">
          {" "}
          GriidAI can make mistakes. Consider checking important information.
        </p>
      </div>
    </div>
  );
});

InputBar.displayName = "InputBar";

export default InputBar;
