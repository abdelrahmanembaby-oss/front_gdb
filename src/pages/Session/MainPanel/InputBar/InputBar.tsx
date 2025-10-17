import { Button, Switch, Textarea } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import { FaStop } from "react-icons/fa";
import { FiSend } from "react-icons/fi";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import { useSSE } from "../../../../hooks/useSSE";
import { selectIsUploading } from "../../../../redux/slices/sessionSlice";
import type { TaskDetails } from "../../../../types/TaskDetails";
import { workflows } from "../../../../utils/data";
import { getBasename } from "../../../../utils/files";
import { SuggestionsPopup } from "./SuggestionsPopup";

export interface UploadedFile {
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

const InputBar: React.FC<InputBarProps> = ({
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
  const [showFileSuggestions, setShowFileSuggestions] = useState(false);
  const [fileSelectedIndex, setFileSelectedIndex] = useState(0);
  const isUploading = useSelector(selectIsUploading)
  const [workflowSuggestions, setWorkflowSuggestions] = useState<string[]>([]);
  const [showWorkflowSuggestions, setShowWorkflowSuggestions] = useState(false);
  const [workflowSelectedIndex, setWorkflowSelectedIndex] = useState(0);
  const { isConnected } = useSSE();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { data: tasks = [] } = useSessionTasks(sessionId);
  const { isAuthenticated } = useAuth();

  const { data: uploadedFiles = [] } = useQuery<UploadedFile[]>({
    queryKey: ["files", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId },
      });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const activeTasks = tasks.filter((t: TaskDetails) =>
    ["PENDING", "PROGRESS", "RETRY"].includes(t.status)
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

  const disableSendButton =
    isLoading ||
    isUploading ||
    isStreaming ||
    (!isConnected && !!sessionId) ||
    (!text && !hasActiveTasks);

  const disableInputBar =
    isLoading || isUploading || isStreaming || hasActiveTasks;

  const getFileIcon = (filename: string) => {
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
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setText(value);

    const fileMatch = value.match(/\b(file):\s*(\S*)$/i);
    const workflowMatch = value.match(/\b(workflow):\s*(\S*)$/i);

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
  };

  const handleSuggestionSelect = (item: string, type: "file" | "workflow") => {
    const regex =
      type === "file" ? /\b(file):\s*\S*$/i : /\b(workflow):\s*\S*$/i;
    const newText = text.replace(regex, `${type}:${item} `);
    setText(newText);
    if (type === "file") setShowFileSuggestions(false);
    else setShowWorkflowSuggestions(false);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const isFileSuggestionsActive =
      showFileSuggestions && fileSuggestions.length > 0;
    const isWorkflowSuggestionsActive =
      showWorkflowSuggestions && workflowSuggestions.length > 0;

    if (isFileSuggestionsActive || isWorkflowSuggestionsActive) {
      const activeSuggestions = isFileSuggestionsActive
        ? fileSuggestions
        : workflowSuggestions;
      const selectedIndex = isFileSuggestionsActive
        ? fileSelectedIndex
        : workflowSelectedIndex;
      const setSelectedIndex = isFileSuggestionsActive
        ? setFileSelectedIndex
        : setWorkflowSelectedIndex;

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
          handleSuggestionSelect(
            activeSuggestions[selectedIndex],
            isFileSuggestionsActive ? "file" : "workflow"
          );
          break;
        case "Escape":
          e.preventDefault();
          if (isFileSuggestionsActive) setShowFileSuggestions(false);
          if (isWorkflowSuggestionsActive) setShowWorkflowSuggestions(false);
          break;
      }
    } else if (e.key === "Enter" && !e.shiftKey && !disableSendButton) {
      e.preventDefault();
      handleSendClick();
    }
  };

  const handleSendClick = () => {
    if (!text.trim()) return;
    onSend(text);
    setText("");
  };

  return (
    <div
      className={`w-full sticky bottom-0 z-20 bg-white border-t border-gray-200 ${!isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
        }`}
    >
      <div className="w-full p-4 border-gray-300 bg-white relative">
        <div className="flex justify-between items-center gap-3">
          <Switch
            isSelected={showToolCalls}
            onValueChange={setShowToolCalls}
            size="sm"
            color="primary"
          >
            <p className="text-xs">Behind the Prompt</p>
          </Switch>

          <Textarea
            ref={textareaRef}
            value={text}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            autoFocus
            minRows={1}
            placeholder={`Enter your prompt ${!!sessionId ? "(type 'file:' or 'workflow:' to search)" : ""
              }`}
            isDisabled={disableInputBar}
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
            >
              <FiSend className="h-5 w-5" />
            </Button>
          )}
        </div>

        {/* Suggestions Popups */}
        {showFileSuggestions && fileSuggestions.length > 0 && (
          <SuggestionsPopup
            suggestions={fileSuggestions}
            selectedIndex={fileSelectedIndex}
            onSelect={(item) => handleSuggestionSelect(item, "file")}
            onClose={() => setShowFileSuggestions(false)}
            getItemIcon={getFileIcon}
          />
        )}

        {showWorkflowSuggestions && workflowSuggestions.length > 0 && (
          <SuggestionsPopup
            suggestions={workflowSuggestions}
            selectedIndex={workflowSelectedIndex}
            onSelect={(item) => handleSuggestionSelect(item, "workflow")}
            onClose={() => setShowWorkflowSuggestions(false)}
          />
        )}
      </div>
    </div>
  );
};

export default InputBar;
