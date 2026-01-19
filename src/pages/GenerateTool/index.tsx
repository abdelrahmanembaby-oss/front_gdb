import { Button, Textarea, Input, Checkbox, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FaArrowLeft, FaCopy, FaHome, FaMagic, FaCode, FaFileCode } from "react-icons/fa";
import { FiSend, FiSave } from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { MarkdownRenderer } from "../../components/MarkdownRenderer";
import ThreeDotsLoading from "../../components/ThreeDotsLoading";
import type { ToolGenerationRequest, ToolGenerationResponse, ToolCreateRequest } from "../../types/api.types";

const TEMPLATES = {
  basic: `from langchain_core.tools import tool

@tool("my_tool", parse_docstring=True)
def my_tool(input_arg: str) -> str:
    """
    A simple tool that processes input.
    
    Args:
        input_arg: The input string to process.
    """
    return f"Processed: {input_arg}"
`,
  background: `from typing import Annotated
from langchain_core.tools import InjectedToolArg
import time

# Note: Check "Run in Background" below!

def heavy_task(
    duration: int,
    session_id: Annotated[str, InjectedToolArg]
) -> str:
    """
    A long-running task that reports progress.
    """
    # Import inside function for runtime availability
    from app.core.redis_pub import publish_to_channel
    from app.constants.task_status import TaskStatus
    
    # Simulate work
    total_steps = 5
    step_duration = duration / total_steps
    
    for i in range(1, total_steps + 1):
        time.sleep(step_duration)
        
        # Publish progress to frontend
        publish_to_channel(f"session:{session_id}", {
            "type": "TASK_STATE",
            "data": {
                "status": TaskStatus.PROGRESS.value, 
                "progress_percent": i * 20,
                "message": f"Processing step {i}/{total_steps}"
            }
        })
        
    return "Task completed successfully"
`,
  file_access: `from langchain_core.tools import tool
from typing import Annotated
from langchain_core.tools import InjectedToolArg
import os
from app.utils.files import get_session_dir

@tool("list_files", parse_docstring=True)
def list_files(
    session_id: Annotated[str, InjectedToolArg]
) -> str:
    """
    List files in the current session directory.
    """
    try:
        session_path = get_session_dir(session_id)
        files = [f for f in os.listdir(session_path) if not f.startswith('.')]
        return "Files: " + ", ".join(files)
    except Exception as e:
        return f"Error: {str(e)}"
`
};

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
  
  const [mode, setMode] = useState<"generate" | "manual">("generate");
  const [manualForm, setManualForm] = useState<ToolCreateRequest>({
    name: "",
    display_name: "",
    type: "tool",
    description: "",
    code: "",
    function_name: "main",
    is_dynamic: true,
    is_background: false,
    status: "approved"
  });

  const handleTemplateSelect = (key: string) => {
      const code = TEMPLATES[key as keyof typeof TEMPLATES];
      if (code) {
          setManualForm(prev => ({ ...prev, code }));
      }
  };

  // Get code from navigation state (when coming from CodeCard)
  const codeFromState = location.state?.code;
  const descriptionFromState = location.state?.description;

  // Set initial prompt when code is passed
  useEffect(() => {
    if (codeFromState) {
      if (mode === "generate") {
        const initialPrompt = `Please create a LangChain tool from this Python code:\n\n\`\`\`python\n${codeFromState}\n\`\`\`\n\n${descriptionFromState ? `Description: ${descriptionFromState}` : ""}`;
        setInputText(initialPrompt);
      } else {
        // Pre-fill manual form if mode is manual (optional, but good UX)
        setManualForm(prev => ({
            ...prev,
            code: codeFromState,
            description: descriptionFromState || prev.description
        }));
      }
      // Clear the state after using it (commented out to allow switching modes with state)
      // window.history.replaceState({}, document.title);
    }
  }, [codeFromState, descriptionFromState, mode]);

  useEffect(() => {
    if (mode === "generate") {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, mode]);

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

  const createToolMutation = useMutation({
    mutationFn: async (data: ToolCreateRequest) => {
        const res = await api.post("/dev/tool", data);
        return res.data;
    },
    onSuccess: () => {
        alert("Tool saved successfully!");
        navigate("/devdashboard/codes");
    },
    onError: (error: any) => {
        alert("Failed to save tool: " + (error?.response?.data?.detail || "Unknown error"));
    }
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

  const handleSaveManual = () => {
      if (!manualForm.name || !manualForm.code) {
          alert("Name and Code are required");
          return;
      }
      createToolMutation.mutate(manualForm);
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
          
          <div className="flex bg-slate-100 p-1 rounded-lg">
             <Button 
                size="sm" 
                variant={mode === "generate" ? "solid" : "light"}
                color={mode === "generate" ? "primary" : "default"}
                startContent={<FaMagic />}
                onPress={() => setMode("generate")}
             >
                AI Generator
             </Button>
             <Button 
                size="sm" 
                variant={mode === "manual" ? "solid" : "light"}
                color={mode === "manual" ? "primary" : "default"}
                startContent={<FaCode />}
                onPress={() => setMode("manual")}
             >
                Manual Entry
             </Button>
          </div>

          {mode === "generate" && threadId && (
            <div className="text-xs text-slate-500">
              Thread ID: {threadId.slice(0, 8)}...
            </div>
          )}
        </div>
      </div>

      {mode === "generate" ? (
        <>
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
                                <div className="flex gap-2 mt-2">
                                    <Button
                                    size="sm"
                                    variant="flat"
                                    color="primary"
                                    startContent={<FaCopy />}
                                    onPress={() => {
                                        const codeMatch = msg.content.match(/```[\s\S]*?\n([\s\S]*?)```/);
                                        if (codeMatch && codeMatch[1]) {
                                        handleCopyToClipboard(codeMatch[1].trim());
                                        }
                                    }}
                                    >
                                    Copy Code
                                    </Button>
                                    <Button
                                    size="sm"
                                    variant="flat"
                                    color="secondary"
                                    startContent={<FaCode />}
                                    onPress={() => {
                                        const codeMatch = msg.content.match(/```[\s\S]*?\n([\s\S]*?)```/);
                                        if (codeMatch && codeMatch[1]) {
                                            setManualForm(prev => ({
                                                ...prev,
                                                code: codeMatch[1].trim()
                                            }));
                                            setMode("manual");
                                        }
                                    }}
                                    >
                                    Edit in Manual Mode
                                    </Button>
                                </div>
                            )}
                            </div>
                        ) : (
                            <div className="whitespace-pre-wrap">{msg.content}</div>
                        )}
                        </div>
                    </div>
                    ))}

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
        </>
      ) : (
        /* Manual Form Area */
        <div className="flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-slate-50">
            <div className="max-w-4xl mx-auto bg-white p-8 rounded-xl shadow-sm border border-slate-200 space-y-6">
                <div className="flex justify-between items-start">
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">Manual Tool Entry</h2>
                        <p className="text-slate-500 text-sm">Define your tool details and paste the Python implementation.</p>
                    </div>
                    
                    <Dropdown>
                        <DropdownTrigger>
                            <Button 
                                variant="flat" 
                                color="primary"
                                startContent={<FaFileCode />}
                            >
                                Insert Template
                            </Button>
                        </DropdownTrigger>
                        <DropdownMenu aria-label="Code Templates" onAction={(key) => handleTemplateSelect(key as string)}>
                            <DropdownItem key="basic">Basic Tool</DropdownItem>
                            <DropdownItem key="background">Background Task (Progress)</DropdownItem>
                            <DropdownItem key="file_access">File System Tool</DropdownItem>
                        </DropdownMenu>
                    </Dropdown>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input 
                        label="Tool Name (Internal)" 
                        placeholder="e.g. my_custom_tool" 
                        value={manualForm.name}
                        onChange={(e) => setManualForm({...manualForm, name: e.target.value})}
                        isRequired
                    />
                    <Input 
                        label="Display Name" 
                        placeholder="e.g. My Custom Tool" 
                        value={manualForm.display_name}
                        onChange={(e) => setManualForm({...manualForm, display_name: e.target.value})}
                        isRequired
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input 
                        label="Function Name" 
                        placeholder="Entry point function name (default: main)" 
                        value={manualForm.function_name}
                        onChange={(e) => setManualForm({...manualForm, function_name: e.target.value})}
                    />
                    
                    <div className="flex items-end pb-2">
                        <Checkbox 
                            isSelected={manualForm.is_background} 
                            onValueChange={(isSelected) => setManualForm({...manualForm, is_background: isSelected})}
                        >
                            Run in Background (Celery)
                        </Checkbox>
                    </div>
                </div>

                <Textarea 
                    label="Description" 
                    placeholder="Describe what this tool does (for LLM context)" 
                    value={manualForm.description}
                    onChange={(e) => setManualForm({...manualForm, description: e.target.value})}
                    minRows={2}
                />

                <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700">Python Code</label>
                    <Textarea
                        value={manualForm.code}
                        onChange={(e) => setManualForm({...manualForm, code: e.target.value})}
                        minRows={15}
                        maxRows={30}
                        placeholder="def main(arg1: str): ..."
                        classNames={{
                            input: "font-mono text-sm"
                        }}
                    />
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                    <Button 
                        color="primary" 
                        startContent={<FiSave />}
                        onPress={handleSaveManual}
                        isLoading={createToolMutation.isPending}
                    >
                        Save Tool
                    </Button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}
