import { Button, Textarea } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FaArrowLeft, FaCopy, FaHome } from "react-icons/fa";
import { FiSend } from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { MarkdownRenderer } from "../../components/MarkdownRenderer";
import ThreeDotsLoading from "../../components/ThreeDotsLoading";
import type { ToolGenerationRequest, ToolGenerationResponse } from "../../types/api.types";

interface ToolGenerationMessage {
  role: "user" | "assistant";
  content: string;
}

export default function GenerateTool() {
  const navigate = useNavigate();
  const location = useLocation();
  const [messages, setMessages] = useState<ToolGenerationMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [threadId, setThreadId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Get code from navigation state (when coming from CodeCard)
  const codeFromState = location.state?.code;
  const descriptionFromState = location.state?.description;

  // Set initial prompt when code is passed
  useEffect(() => {
    if (codeFromState) {
      const initialPrompt = `Please create a LangChain tool from this Python code:\n\n\`\`\`python\n${codeFromState}\n\`\`\`\n\n${descriptionFromState ? `Description: ${descriptionFromState}` : ""}`;
      setInputText(initialPrompt);
      // Clear the state after using it
      window.history.replaceState({}, document.title);
    }
  }, [codeFromState, descriptionFromState]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const generateToolMutation = useMutation({
    mutationFn: async (userPrompt: string) => {
      const payload: ToolGenerationRequest = {
        user_prompt: userPrompt,
        thread_id: threadId,
        temperature: 0.7,
      };
      const res = await api.post<ToolGenerationResponse>("/dev/generate-tool", payload);
      return res.data;
    },
    onSuccess: (data) => {
      setThreadId(data.thread_id);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.assistant_response },
      ]);
    },
    onError: (error: any) => {
      const errorMessage =
        error?.response?.data?.detail || "Failed to generate tool. Please try again.";
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${errorMessage}`,
        },
      ]);
    },
  });

  const handleSend = () => {
    if (!inputText.trim() || generateToolMutation.isPending) return;

    // Add user message
    setMessages((prev) => [...prev, { role: "user", content: inputText }]);

    // Call API
    generateToolMutation.mutate(inputText);

    // Clear input
    setInputText("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCopyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              startContent={<FaHome />}
              onPress={() => navigate("/")}
              variant="flat"
              size="sm"
            >
              Home
            </Button>
            <Button
              startContent={<FaArrowLeft />}
              onPress={() => navigate("/devdashboard/codes")}
              variant="flat"
              size="sm"
              className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
            >
              Back to Codes
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">
                LangChain Tool Generator
              </h1>
              <p className="text-sm text-slate-600">
                Convert your Python code to LangChain tools with AI
              </p>
            </div>
          </div>
          {threadId && (
            <div className="text-xs text-slate-500">
              Thread ID: {threadId.slice(0, 8)}...
            </div>
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-white">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-bold text-slate-800 mb-4">
                Welcome to Tool Generator
              </h2>
              <p className="text-slate-600 text-lg mb-6">
                Start a conversation to convert your Python code into LangChain tools.
                Just describe what you want or paste your code below!
              </p>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-left">
                <p className="text-sm text-slate-700 mb-2">
                  <strong>Tip:</strong> You can:
                </p>
                <ul className="text-sm text-slate-600 list-disc list-inside space-y-1">
                  <li>Paste Python code and ask to convert it to a LangChain tool</li>
                  <li>Describe functionality and let AI generate the tool</li>
                  <li>Refine and iterate on generated tools through conversation</li>
                  <li>Copy the final code and use it in your project</li>
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-6xl mx-auto space-y-5">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex items-end ${
                  msg.role === "user" ? "justify-end pr-6" : "justify-start"
                }`}
              >
                <div
                  className={`relative space-y-1 p-3 sm:p-4 rounded-2xl text-sm shadow leading-snug w-fit max-w-2xl min-w-[9rem] ${
                    msg.role === "user"
                      ? "bg-blue-50 text-gray-900 rounded-br-none"
                      : "bg-gray-100 text-gray-900 rounded-bl-none"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <div className="space-y-3">
                      <MarkdownRenderer>{msg.content}</MarkdownRenderer>
                      {msg.content.includes("```") && (
                        <Button
                          size="sm"
                          variant="flat"
                          color="primary"
                          startContent={<FaCopy />}
                          onPress={() => {
                            // Extract code from markdown code blocks
                            const codeMatch = msg.content.match(/```[\s\S]*?\n([\s\S]*?)```/);
                            if (codeMatch && codeMatch[1]) {
                              handleCopyToClipboard(codeMatch[1].trim());
                            }
                          }}
                          className="mt-2"
                        >
                          Copy Code
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>
              </div>
            ))}

            {/* Loading indicator */}
            {generateToolMutation.isPending && (
              <div className="flex items-end justify-start">
                <div className="relative space-y-1 p-3 sm:p-4 rounded-2xl text-sm shadow leading-snug w-fit bg-gray-100 text-gray-900 rounded-bl-none">
                  <ThreeDotsLoading />
                </div>
              </div>
            )}

            <div ref={bottomRef} className="h-4" />
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="w-full sticky bottom-0 z-20 bg-white border-t border-gray-200">
        <div className="w-full p-4 bg-white">
          <div className="max-w-6xl mx-auto flex justify-between items-center gap-3">
            <Textarea
              ref={textareaRef}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
              minRows={1}
              maxRows={10}
              placeholder="Describe your tool or paste Python code here..."
              isDisabled={generateToolMutation.isPending}
              className="flex-1"
            />

            <Button
              isDisabled={!inputText.trim() || generateToolMutation.isPending}
              onPress={handleSend}
              isIconOnly
              aria-label="Send"
              color="primary"
              size="lg"
            >
              <FiSend className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
