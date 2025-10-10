import { Button, Switch, Textarea } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import { FaFile, FaStop } from "react-icons/fa";
import { FiSend } from "react-icons/fi";
import { IoMdClose } from "react-icons/io";
// import { useParams } from "react-router-dom"; // Assuming this is available in your project
import { useParams } from "react-router-dom";
import api from "../../../axios/Axios";
import { useAuth } from "../../../hooks/useAuth";
import { useSessionTasks } from "../../../hooks/useSessionTasks";
import type { TaskDetails } from "../../../types/TaskDetails";

export interface UploadedFile {
  name: string;
  url: string;
}

interface InputBarProps {
  showToolCalls: boolean;
  setShowToolCalls: React.Dispatch<React.SetStateAction<boolean>>;
  isUploading: boolean;
  isStreaming: boolean;
  isLoading: boolean;
  onSend: (text: string) => void;
  cancelStream: () => void;
}

const InputBar: React.FC<InputBarProps> = ({
  showToolCalls,
  setShowToolCalls,
  isUploading,
  isStreaming,
  isLoading,
  onSend,
  cancelStream,
}) => {
  const { id: sessionId } = useParams<{ id: string }>(); // Assuming this is available in your project

  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const suggestionRefs = useRef<(HTMLLIElement | null)[]>([]);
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

  const activeTasks = tasks.filter(
    (t: TaskDetails) =>
      t.name === "run_python_task" &&
      ["PENDING", "PROGRESS", "RETRY"].includes(t.status)
  );

  const hasActiveTasks = activeTasks?.length > 0;

  // Mutation for stopping all tasks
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

  // Scroll selected item into view
  useEffect(() => {
    if (showSuggestions && suggestionRefs.current[selectedIndex]) {
      suggestionRefs.current[selectedIndex]?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [selectedIndex, showSuggestions]);

  // Reset selected index when suggestions change
  useEffect(() => {
    setSelectedIndex(0);
  }, [suggestions]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setText(value);

    const match = value.match(/\b(file):\s*(\S*)$/i);
    if (match) {
      const query = match[2].toLowerCase();
      const filtered = uploadedFiles
        .map((f) => f.name)
        .filter((name) => name.toLowerCase().includes(query));
      setSuggestions(filtered);
      setShowSuggestions(filtered.length > 0);
    } else {
      setShowSuggestions(false);
    }
  };

  const handleSuggestionClick = (filename: string) => {
    const baseName = filename.split("/").pop() || filename;
    const newText = text.replace(/\b(file):\s*\S*$/i, `file:${baseName} `);
    setText(newText);
    setShowSuggestions(false);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && suggestions.length > 0) {
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setSelectedIndex((prev) =>
            prev < suggestions.length - 1 ? prev + 1 : prev
          );
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
          break;
        case "Tab":
          e.preventDefault();
          if (e.shiftKey) {
            setSelectedIndex((prev) =>
              prev > 0 ? prev - 1 : suggestions.length - 1
            );
          } else {
            setSelectedIndex((prev) =>
              prev < suggestions.length - 1 ? prev + 1 : 0
            );
          }
          break;
        case "Enter":
          if (showSuggestions) {
            e.preventDefault();
            handleSuggestionClick(suggestions[selectedIndex]);
          } else if (!e.shiftKey && !disableSendButton) {
            e.preventDefault();
            handleSendClick();
          }
          break;
        case "Escape":
          e.preventDefault();
          setShowSuggestions(false);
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

  const disableSendButton =
    isLoading || isUploading || isStreaming || (!text && !hasActiveTasks);

  const disableInputBar =
    isLoading || isUploading || isStreaming || hasActiveTasks;

  const getFileExtension = (filename: string) => {
    const ext = filename.split(".").pop()?.toLowerCase();
    return ext || "";
  };

  const getFileIcon = (filename: string) => {
    const ext = getFileExtension(filename);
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

  return (
    <div className="w-full p-4 border-gray-300 bg-white relative">
      <div className="flex justify-between items-center gap-3">
        {/* Hide ToolCalls switch */}
        <Switch
          isSelected={showToolCalls}
          onValueChange={setShowToolCalls}
          size="sm"
          color="primary"
        >
          <p className="text-xs">Behind&nbsp;The &nbsp; Prompt</p>
        </Switch>

        <Textarea
          ref={textareaRef}
          value={text}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          autoFocus
          minRows={1}
          placeholder={`Enter your prompt ${
            !!sessionId ? "(type 'file:' to search files)" : ""
          }`}
          isDisabled={disableInputBar}
        />

        {/* Send / Stop button */}
        {isStreaming || hasActiveTasks ? (
          <Button
            isDisabled={stopTasksMutation.isPending}
            onPress={() => {
              if (isStreaming) {
                cancelStream();
              }
              if (hasActiveTasks) {
                stopTasksMutation.mutate();
              }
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

      {/* Modern File Suggestions Popup */}
      {showSuggestions && suggestions.length > 0 && (
        <div className="absolute left-4 right-4 bottom-20 z-50">
          <div className="bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden backdrop-blur-sm">
            {/* Header */}
            <div className="px-4 py-2 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                  Select File ({suggestions.length})
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-500">
                    ↑↓ Navigate • Tab • Enter to select
                  </span>
                  <button
                    onClick={() => setShowSuggestions(false)}
                    className="p-1 rounded hover:bg-gray-200 transition-colors duration-150 group"
                    aria-label="Close suggestions"
                  >
                    <IoMdClose className="w-4 h-4 text-gray-500 group-hover:text-gray-700" />
                  </button>
                </div>
              </div>
            </div>

            {/* Suggestions List */}
            <ul className="max-h-64 overflow-y-auto">
              {suggestions.map((sugg, index) => {
                const displayName = sugg.split("/").pop() || sugg;
                const isSelected = index === selectedIndex;

                return (
                  <li
                    key={index}
                    ref={(el) => (suggestionRefs.current[index] = el)}
                    onClick={() => handleSuggestionClick(sugg)}
                    className={`
                      px-4 py-3 cursor-pointer transition-all duration-150
                      flex items-center gap-3 group
                      ${
                        isSelected
                          ? "bg-gradient-to-r from-blue-500 to-indigo-500 text-white"
                          : "hover:bg-gray-50"
                      }
                      border-b border-gray-100 last:border-b-0
                    `}
                  >
                    <FaFile
                      className={`
                        flex-shrink-0 transition-transform duration-150
                        ${
                          isSelected
                            ? "text-white scale-110"
                            : getFileIcon(displayName)
                        }
                        ${!isSelected && "group-hover:scale-110"}
                      `}
                    />
                    <div className="flex-1 min-w-0">
                      <p
                        className={`
                        text-sm font-medium truncate
                        ${isSelected ? "text-white" : "text-gray-900"}
                      `}
                      >
                        {displayName}
                      </p>
                      {sugg.includes("/") && (
                        <p
                          className={`
                          text-xs truncate mt-0.5
                          ${isSelected ? "text-blue-100" : "text-gray-500"}
                        `}
                        >
                          {sugg}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <div className="flex-shrink-0">
                        <kbd className="px-2 py-1 text-xs font-semibold bg-white/20 rounded border border-white/30">
                          ↵
                        </kbd>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default InputBar;
