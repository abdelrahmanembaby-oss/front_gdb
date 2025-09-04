import { Button, Switch, Textarea } from "@heroui/react";
import { useState } from "react";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import { FiSend } from "react-icons/fi";
import { MdOutlineFileUpload } from "react-icons/md";
import { useSessionTasks } from "../../../hooks/useSessionTasks";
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
}) => {
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const { data: sessionTasks = [] } = useSessionTasks(sessionId);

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
    isLoading ||
    isUploading ||
    isStreaming ||
    !text ||
    sessionTasks.some((task) =>
      ["PENDING", "PROGRESS", "RETRY"].includes(task.status)
    );
  const disableUploadButton = isLoading || isUploading || isStreaming;

  return (
    <div className="w-full p-4 border-gray-300 bg-white relative">
      <div className="flex justify-between items-center gap-3">
        {/* Upload button */}
        <Button
          isDisabled={disableUploadButton}
          onPress={async () => {
            // Ensure session exists before showing UploadModal
            if (!sessionId) {
              const newSession = await createNewSession(""); // create without text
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
          onKeyDown={(e) => {
            if (disableSendButton) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSendClick();
            }
          }}
        />

        <Button
          isDisabled={disableSendButton}
          onPress={handleSendClick}
          isIconOnly
          aria-label="Send"
          color="default"
        >
          {isStreaming ? (
            <AiOutlineLoading3Quarters className="h-5 w-5 animate-spin" />
          ) : (
            <FiSend className="h-5 w-5" />
          )}
        </Button>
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
