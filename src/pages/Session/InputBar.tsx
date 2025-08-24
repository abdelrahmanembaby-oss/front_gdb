import { Button, Textarea } from "@heroui/react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/Axios";
import type { Message } from "../../types/Message";

export interface UploadedFile {
  name: string;
  url: string;
}

interface InputBarProps {
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  sessionId: string | null;
  uploadedFiles: UploadedFile[];
  onFilesUploaded: () => void;
  onSendQuery: () => void;
  isUploading: boolean;
}

interface StreamResponse {
  thread_id: string;
  content: string;
  langgraph_node: string;
  done: boolean;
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
  const handleStreamingResponse = async (
    currentSessionId: string,
    query: string
  ) => {
    try {
      const token = localStorage.getItem("access_token");
      const provider = (
        localStorage.getItem(`llm_model_${currentSessionId}`) || "openai"
      ).split("/")[0];

      const response = await fetch(
        `${api.defaults.baseURL}/agent/stream?session_id=${currentSessionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ query, llm_provider: provider }),
        }
      );

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No readable stream available");

      const decoder = new TextDecoder();
      let buffer = "";
      let currentMessageId: string | null = null;
      let hasSeenToolCall = false;
      let hasSeenAnalyst = false; // Track if we've seen analyst content

      // Create initial thinking message
      const initialMessageId = crypto.randomUUID();
      setMessages((prev) => [
        ...prev,
        {
          id: initialMessageId,
          content: "",
          type: "ai",
          isStreaming: true,
          additional_kwargs: { created_at: new Date().toISOString() },
        },
      ]);
      currentMessageId = initialMessageId;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const dataStr = line.slice(6).trim();
          if (!dataStr) continue;

          const data: StreamResponse = JSON.parse(dataStr);

          if (data.done) {
            setMessages((prev) =>
              prev.map((msg) => ({
                ...msg,
                isStreaming: false,
                isAnalyzing: false,
              }))
            );
            return;
          }

          if (data.langgraph_node === "analyst") {
            hasSeenAnalyst = true;
            hasSeenToolCall = false; // Reset tool call flag when analyst starts

            // Append to current message
            if (currentMessageId) {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageId
                    ? {
                      ...msg,
                      content: msg.content + (data.content || ""),
                      isAnalyzing: false,
                      isStreaming: true,
                    }
                    : msg
                )
              );
            }
          } else if (data.langgraph_node === "tool_call" && !hasSeenToolCall) {
            hasSeenToolCall = true;

            // If we haven't seen analyst content yet, update the thinking message to tool call
            if (!hasSeenAnalyst && currentMessageId) {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === currentMessageId
                    ? {
                      ...msg,
                      isAnalyzing: true,
                      isStreaming: false,
                    }
                    : msg
                )
              );
            } else {
              // First, stop loading animation on current message
              if (currentMessageId) {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === currentMessageId
                      ? { ...msg, isStreaming: false }
                      : msg
                  )
                );
              }

              // Then create new tool call message
              const toolCallMessageId = crypto.randomUUID();
              setMessages((prev) => [
                ...prev,
                {
                  id: toolCallMessageId,
                  content: "",
                  type: "ai",
                  isAnalyzing: true,
                  isStreaming: false,
                  additional_kwargs: { created_at: new Date().toISOString() },
                },
              ]);
              currentMessageId = toolCallMessageId;
            }
          }
        }
      }
    } catch (error) {
      console.error("Streaming error:", error);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          content: `❌ Failed: ${error instanceof Error ? error.message : "Unknown"
            }`,
          type: "ai",
          additional_kwargs: { created_at: new Date().toISOString() },
        },
      ]);
    }
  };

  const handleSend = async () => {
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

    // Add human message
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

    setText("");
    setLoading(true);

    try {
      await handleStreamingResponse(currentSessionId, text);
      onSendQuery();
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setLoading(false);
    }
  };

  const disableSendButton = loading || isUploading;

  return (
    <div className="w-full p-4 border-gray-300 bg-white relative">
      <div className="flex justify-between items-center gap-3">
        <Button
          isDisabled={disableSendButton}
          disabled={disableSendButton}
          onPress={onFilesUploaded}
          isIconOnly
          aria-label="Upload files"
          variant="bordered"
        >
          📎
        </Button>

        <Textarea
          value={text}
          onChange={handleInputChange}
          minRows={1}
          placeholder="Enter your prompt"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />

        <Button
          isDisabled={disableSendButton}
          disabled={disableSendButton}
          onPress={handleSend}
          isIconOnly
          aria-label="Send"
          color="default"
        >
          {loading ? "⏳" : "➤"}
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
