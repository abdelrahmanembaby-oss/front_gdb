import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../../api/Axios";
import type { LangChainMessage } from "../../../types/LangchainMessage";

export interface UploadedFile {
  name: string;
  url: string;
}

interface InputBarProps {
  setMessages: React.Dispatch<React.SetStateAction<LangChainMessage[]>>;
  sessionId: string | null;
  uploadedFiles: UploadedFile[];
  onFilesUploaded: () => void;
  onSendQuery: () => void;
  isUploading: boolean;
}

const InputBar: React.FC<InputBarProps> = ({
  setMessages,
  sessionId,
  uploadedFiles,
  onFilesUploaded,
  onSendQuery,
  isUploading,
}) => {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const navigate = useNavigate();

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    let currentSessionId = sessionId;

    if (!currentSessionId) {
      try {
        const res = await api.post("/session");
        currentSessionId = res.data.session_id;
        navigate(`/session/${currentSessionId}`, {
          state: { initialMessage: text },
        });
      } catch (err) {
        console.error("Failed to create session:", err);
        return;
      }
    }

    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        content: text,
        additional_kwargs: {
          created_at: new Date().toISOString(),
        },
        response_metadata: {},
        type: "human",
        name: null,
        example: false,
      },
    ]);

    setText("");

    try {
      setLoading(true);

      const selectedModel = localStorage.getItem("llm_model") || "openai";

      const runRes = await api.post(
        "/agent/run",
        { query: text, llm_provider: selectedModel },
        { params: { session_id: currentSessionId } }
      );

      const data = await runRes.data;
      const lastMessage = data.messages[data.messages.length - 1];

      if (lastMessage?.type === "ai") {
        setMessages((prev) => [...prev, lastMessage]);
      }

      onSendQuery();
    } catch (err) {
      console.error("Error:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          content: "❌ Failed to process request.",
          additional_kwargs: {
            created_at: new Date().toISOString(),
          },
          response_metadata: {},
          type: "ai",
          name: null,
          example: false,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const disableSendButton = loading || isUploading;

  return (
    <div className="w-full p-4 border-gray-300 bg-white relative">
      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap items-center gap-3"
      >
        <button
          type="button"
          className="text-xl cursor-pointer"
          onClick={onFilesUploaded}
          title="Upload files"
        >
          📎
        </button>

        <input
          type="text"
          value={text}
          onChange={handleInputChange}
          placeholder="Enter Prompt"
          className="flex-1 px-4 py-2 border border-gray-300 rounded-md"
        />

        <button
          type="submit"
          disabled={disableSendButton}
          className={`w-10 h-10 rounded-full text-lg flex items-center justify-center z-50 
            ${disableSendButton
              ? "bg-gray-400 cursor-not-allowed"
              : "bg-black hover:bg-gray-800 text-white"
            }`}
        >
          {sessionId && loading ? "⏳" : "➤"}
        </button>
      </form>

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
