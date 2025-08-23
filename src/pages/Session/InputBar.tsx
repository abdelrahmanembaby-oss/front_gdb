import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/Axios";
import type { LangChainMessage } from "../../types/LangchainMessage";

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
      const selectedModel =
        localStorage.getItem(`llm_model_${currentSessionId}`) || "openai";
      const provider = selectedModel.split("/")[0];
      const token = localStorage.getItem("access_token");

      const response = await fetch(
        `${api.defaults.baseURL}/agent/stream?session_id=${currentSessionId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            query: query,
            llm_provider: provider,
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("No readable stream available");
      }

      let buffer = "";
      let hasStartedStreaming = false;
      let isToolPhase = false;
      let analysisMessageId: string | null = null;
      let aiMessageId: string | null = null;

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || ""; // Keep incomplete line in buffer

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const dataStr = line.slice(6).trim();
              if (!dataStr) continue;
              
              const data: StreamResponse = JSON.parse(dataStr);

              if (data.done) {
                // Mark final AI message as complete
                if (aiMessageId) {
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === aiMessageId
                        ? { ...msg, isStreaming: false }
                        : msg
                    )
                  );
                }
                return;
              }

              // Handle the workflow: tool_call -> analyst
              if (data.langgraph_node === "tool_call") {
                // Tool is being executed
                if (!isToolPhase) {
                  isToolPhase = true;
                  // Add analysis message
                  analysisMessageId = crypto.randomUUID();
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: analysisMessageId!,
                      content: "",
                      additional_kwargs: {
                        created_at: new Date().toISOString(),
                      },
                      response_metadata: {},
                      type: "ai",
                      name: null,
                      example: false,
                      isAnalyzing: true,
                      isStreaming: true,
                    },
                  ]);
                }
                // Tool calls with content are usually tool outputs - we don't display them
                if (data.content) {
                  console.log("Tool output:", data.content);
                }
              } else if (data.langgraph_node === "analyst") {
                // Analyst is generating the response
                if (data.content) {
                  // We have actual content to stream
                  if (!hasStartedStreaming) {
                    hasStartedStreaming = true;
                    
                    // Remove analysis message if it exists
                    if (analysisMessageId) {
                      setMessages((prev) =>
                        prev.filter((msg) => msg.id !== analysisMessageId)
                      );
                    }

                    // Create new AI message for streaming content
                    aiMessageId = crypto.randomUUID();
                    setMessages((prev) => [
                      ...prev,
                      {
                        id: aiMessageId!,
                        content: data.content,
                        additional_kwargs: {
                          created_at: new Date().toISOString(),
                        },
                        response_metadata: {},
                        type: "ai",
                        name: null,
                        example: false,
                        isStreaming: true,
                      },
                    ]);
                  } else if (aiMessageId) {
                    // Continue streaming content to existing AI message
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === aiMessageId
                          ? {
                              ...msg,
                              content: msg.content + data.content,
                            }
                          : msg
                      )
                    );
                  }
                } else if (!hasStartedStreaming && !isToolPhase) {
                  // Analyst node with empty content - show thinking state
                  if (!aiMessageId) {
                    aiMessageId = crypto.randomUUID();
                    setMessages((prev) => [
                      ...prev,
                      {
                        id: aiMessageId!,
                        content: "",
                        additional_kwargs: {
                          created_at: new Date().toISOString(),
                        },
                        response_metadata: {},
                        type: "ai",
                        name: null,
                        example: false,
                        isAnalyzing: true,
                        isStreaming: true,
                      },
                    ]);
                  }
                }
              }
            } catch (e) {
              console.error("Error parsing SSE data:", e, "Line:", line);
            }
          }
        }
      }
    } catch (error) {
      console.error("Streaming error:", error);
      // Add error message
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          content: `❌ Failed to process request: ${error instanceof Error ? error.message : 'Unknown error'}`,
          additional_kwargs: {
            created_at: new Date().toISOString(),
          },
          response_metadata: {},
          type: "ai",
          name: null,
          example: false,
        },
      ]);
    }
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

    // Add human message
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

    const queryText = text;
    setText("");
    setLoading(true);

    try {
      await handleStreamingResponse(currentSessionId, queryText);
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
            ${
              disableSendButton
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-black hover:bg-gray-800 text-white"
            }`}
        >
          {loading ? "⏳" : "➤"}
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