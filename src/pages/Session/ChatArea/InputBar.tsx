import { addToast, Button, Switch, Textarea } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import { FaStop } from "react-icons/fa";
import { FiSend } from "react-icons/fi";
import { MdOutlineFileUpload } from "react-icons/md";
import api from "../../../axios/Axios";
import { useSessionTasks } from "../../../hooks/useSessionTasks";
import type { TaskDetails } from "../../../types/TaskDetails";

export interface UploadedFile {
  name: string;
  url: string;
}

interface InputBarProps {
  hideToolCalls: boolean;
  setHideToolCalls: React.Dispatch<React.SetStateAction<boolean>>;
  setUploadPanelCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  uploadedFiles: UploadedFile[];
  isUploading: boolean;
  isStreaming: boolean;
  isLoading: boolean;
  onSend: (text: string) => void;
  sessionId?: string;
  createNewSession: (text: string) => Promise<void>;
  cancelStream: () => void;
}

const InputBar: React.FC<InputBarProps> = ({
  hideToolCalls,
  setHideToolCalls,
  setUploadPanelCollapsed,
  uploadedFiles,
  isUploading,
  isStreaming,
  isLoading,
  onSend,
  sessionId,
  createNewSession,
  cancelStream,
}) => {
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const queryClient = useQueryClient();
  const { data: tasks = [] } = useSessionTasks(sessionId);

  const activeTasks = tasks.filter((t: TaskDetails) =>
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
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["active-agent-tasks", sessionId],
      });
      if (data?.length > 0) {
        addToast({
          title: "Tasks Stopped",
          description: `Cancelling ${data.length} running task(s)...`,
          color: "success",
        });
      }
    },
    onError: (err) => {
      console.error("Failed to stop tasks:", err);
    },
  });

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
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const handleSuggestionClick = (filename: string) => {
    const baseName = filename.split("/").pop() || filename;
    const newText = text.replace(/\b(file):\s*\S*$/i, `file:${baseName} `);
    setText(newText);
    setShowSuggestions(false);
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

  const disableUploadButton = isLoading || isUploading || isStreaming;

  return (
    <div className="w-full p-4 border-gray-300 bg-white relative">
      <div className="flex justify-between items-center gap-3">
        {/* Upload button */}
        <Button
          isDisabled={disableUploadButton}
          onPress={async () => {
            if (!sessionId) {
              await createNewSession(""); // create without text
            }
            setUploadPanelCollapsed((prev) => !prev);
          }}
          isIconOnly
          aria-label="Upload files"
          variant="bordered"
        >
          <MdOutlineFileUpload size={18} />
        </Button>

        {/* Hide ToolCalls switch */}
        <Switch
          isSelected={hideToolCalls}
          onValueChange={setHideToolCalls}
          size="sm"
          color="primary"
        >
          <p className="text-xs">Hide&nbsp;Tool &nbsp; Calls</p>
        </Switch>

        <Textarea
          value={text}
          onChange={handleInputChange}
          minRows={1}
          placeholder="Enter your prompt"
          isDisabled={disableInputBar}
          onKeyDown={(e) => {
            if (disableSendButton) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSendClick();
            }
          }}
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

      {showSuggestions && suggestions.length > 0 && (
        <ul className="absolute left-14 bottom-16 w-[calc(100%-4rem)] bg-white border border-gray-300 max-h-40 overflow-y-auto rounded shadow z-50">
          {suggestions.map((sugg, index) => (
            <li
              key={index}
              onClick={() => handleSuggestionClick(sugg)}
              className="px-4 py-2 cursor-pointer hover:bg-gray-100"
            >
              {sugg.split("/").pop()}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default InputBar;
