import { Button, Switch, Textarea } from "@heroui/react";
import { useState } from "react";
import { MdOutlineFileUpload } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import api from "../../../axios/Axios";
import { useStreaming } from "../../../hooks/useStreaming";
import type { Message } from "../../../types/Message";

export interface UploadedFile {
  name: string;
  url: string;
}

interface InputBarProps {
  hideToolCalls: boolean;
  setHideToolCalls: React.Dispatch<React.SetStateAction<boolean>>;
  setUploadPanelCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  sessionId: string | null;
  uploadedFiles: UploadedFile[];
  onSendQuery: () => void;
  isUploading: boolean;
}

const InputBar: React.FC<InputBarProps> = ({
  setMessages,
  sessionId,
  uploadedFiles,
  onSendQuery,
  isUploading,
  hideToolCalls,
  setUploadPanelCollapsed,
  setHideToolCalls,
}) => {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const navigate = useNavigate();

  const { streamResponse, isStreaming } = useStreaming({
    setMessages,
    onComplete: () => {
      onSendQuery();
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

  const handleSend = async () => {
    if (!text.trim()) return;

    let currentSessionId = sessionId;

    if (!currentSessionId) {
      try {
        setLoading(true);
        const res = await api.post("/session", {
          prompt: text,
        });
        currentSessionId = res.data.session_id;
        navigate(`/session/${currentSessionId}`, {
          state: { initialMessage: text },
        });
      } catch (err) {
        console.error("Failed to create session:", err);
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    }

    const humanMessageId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      {
        id: humanMessageId,
        content: text,
        additional_kwargs: { created_at: new Date().toISOString() },
        type: "human",
        name: null,
      },
    ]);

    const currentText = text;
    setText("");

    try {
      await streamResponse(currentSessionId, currentText);
    } catch (error) {
      console.error("Stream error:", error);
    }
  };

  const disableSendButton = loading || isUploading || isStreaming || !text;
  const disableUploadButton =
    loading || isUploading || isStreaming || !sessionId;

  return (
    <div className="w-full p-4 border-gray-300 bg-white relative">
      <div className="flex justify-between items-center gap-3">
        {/* Upload button */}
        <Button
          isDisabled={disableUploadButton}
          onPress={() => setUploadPanelCollapsed((prev) => !prev)}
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
              handleSend();
            }
          }}
        />

        <Button
          isDisabled={disableSendButton}
          onPress={handleSend}
          isIconOnly
          aria-label="Send"
          color="default"
        >
          {loading || isStreaming ? "⏳" : "➤"}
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
