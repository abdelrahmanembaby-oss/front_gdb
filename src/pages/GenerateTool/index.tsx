import { Button, Checkbox, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input, Select, SelectItem, Textarea, addToast } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FaArrowLeft, FaCode, FaFileCode, FaHome, FaMagic, FaTrash } from "react-icons/fa";
import { FiSave, FiSend } from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import api from "../../axios/Axios";
import { MarkdownRenderer } from "../../components/MarkdownRenderer";
import PythonCodeEditor, { usePythonCodeValidation } from "../../components/PythonCodeEditor";
import ThreeDotsLoading from "../../components/ThreeDotsLoading";
import type { RootState } from "../../redux/store";
import { 
    setMessages, 
    addMessage, 
    setThreadId, 
    setMode, 
    updateManualForm, 
    applyGeneratedResult, 
    selectMessageResult,
    setLoading,
    resetState,
    type ToolGenerationMessage
} from "../../redux/slices/toolGenerationSlice";
import type { ToolCreateRequest, ToolGenerationRequest, ToolGenerationResponse } from "../../types/api.types";

const TEMPLATES = {    basic: `from app.sdk import context

def my_tool(input_arg: str) -> str:
    """
    A simple tool that processes input.
    
    Args:
        input_arg: The input string to process.
    """
    try:
        # Example processing logic
        result = f"Processed: {input_arg}"
        
        # Log to UI if needed
        context.report_progress(f"Finished processing {input_arg}", percent=100)
        
        return result
    except Exception as e:
        return f"ERROR: {str(e)}"
`,
    background: `from app.sdk import context
import time

# Note: Check "Run in Background" below!

def heavy_task(duration: int = 10) -> str:
    """
    A long-running task that reports progress using the SDK.
    
    Args:
        duration: Total duration in seconds.
    """
    try:
        context.report_progress("Starting heavy task...", percent=0)
        
        total_steps = 5
        step_duration = duration / total_steps
        
        for i in range(1, total_steps + 1):
            time.sleep(step_duration)
            
            percent = int((i / total_steps) * 100)
            context.report_progress(
                f"Processing step {i}/{total_steps}", 
                percent=percent
            )
            
        return "Task completed successfully"
    except Exception as e:
        return f"ERROR: {str(e)}"
`,
    file_access: `from app.sdk import storage
from typing import List

def list_files(directory: str = ".") -> str:
    """
    List files in a specific directory within the session workspace.
    
    Args:
        directory: Subdirectory to list (default: root of workspace).
    """
    try:
        if not storage.exists(directory):
            return f"ERROR: Directory '{directory}' does not exist."

        # storage.list_dir returns a list of filenames relative to the directory
        files = storage.list_dir(directory)
        
        # Filter hidden files if desired
        visible_files = [f for f in files if not f.startswith('.')]
        
        if not visible_files:
            return "No files found."
            
        return "Files:\n" + "\n".join(visible_files)
    except Exception as e:
        return f"ERROR: {str(e)}"
`
};

export default function GenerateTool() {
    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch();
    
    // Redux State
    const { messages, threadId, mode, manualForm, isLoading } = useSelector(
        (state: RootState) => state.toolGeneration
    );

    const bottomRef = useRef<HTMLDivElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    // Local state for input just for typing
    const [inputText, setInputText] = useState("");
    
    // Validation State
    const { hasValidationErrors } = usePythonCodeValidation(
        manualForm.code || "",
        {
            isBackground: !!manualForm.is_background,
            functionName: manualForm.function_name || "main",
            type: manualForm.type
        }
    );

    const handleTemplateSelect = (key: string) => {
        const code = TEMPLATES[key as keyof typeof TEMPLATES];
        if (code) {
            dispatch(updateManualForm({ code }));
        }
    };

    // Get code from navigation state (when coming from CodeCard)
    const codeFromState = location.state?.code;
    const descriptionFromState = location.state?.description;

    // Set initial prompt when code is passed
    useEffect(() => {
        if (codeFromState) {
            // 1. Pre-fill AI Generator prompt
            const initialPrompt = `Please create a tool from this Python code:\n\n\`\`\`python\n${codeFromState}\n\`\`\`\n\n${descriptionFromState ? `Description: ${descriptionFromState}` : ""}`;
            setInputText(initialPrompt);

            // 2. Pre-fill Manual Form
            dispatch(updateManualForm({
                code: codeFromState,
                description: descriptionFromState || manualForm.description
            }));

            // 3. Clear navigation state
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [codeFromState, descriptionFromState, dispatch, navigate, location.pathname, manualForm.description]);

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
            dispatch(setThreadId(data.thread_id));
            dispatch(applyGeneratedResult(data.result));
            dispatch(setLoading(false));
            
            // If code was generated, show toast
            if (data.result.code) {
                 addToast({
                    title: "Tool Generated",
                    description: "Configuration form has been updated with generated code.",
                    color: "success"
                });
            }
        },
        onError: (error: any) => {
            const errorMessage =
                error?.response?.data?.detail || "Failed to generate tool. Please try again.";
            
            dispatch(addMessage({
                role: "assistant",
                content: `Error: ${errorMessage}`,
                timestamp: Date.now()
            }));
            dispatch(setLoading(false));
        },
    });

    const createToolMutation = useMutation({
        mutationFn: async (data: ToolCreateRequest) => {
            const res = await api.post("/dev/tool", data);
            return res.data;
        },
        onSuccess: () => {
            addToast({
                title: "Success",
                description: "Tool saved successfully!",
                color: "success"
            });
            navigate("/devdashboard/tools");
        },
        onError: (error: any) => {
            addToast({
                title: "Error",
                description: "Failed to save tool: " + (error?.response?.data?.detail || "Unknown error"),
                color: "danger"
            });
        }
    });

    const handleSend = () => {
        if (!inputText.trim() || isLoading) return;

        // Add user message
        dispatch(addMessage({ role: "user", content: inputText, timestamp: Date.now() }));
        dispatch(setLoading(true));

        // Call API
        generateToolMutation.mutate(inputText);

        // Clear input
        setInputText("");
    };

    const handleSaveManual = () => {
        if (!manualForm.name || !manualForm.code) {
            addToast({
                title: "Required Fields",
                description: "Name and Code are required",
                color: "warning"
            });
            return;
        }

        if (hasValidationErrors) {
            addToast({
                title: "Validation Errors",
                description: "Please fix the validation errors before saving.",
                color: "danger"
            });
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
                            onPress={() => navigate("/devdashboard/tools")}
                            variant="flat"
                            size="sm"
                            className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
                        >
                            Back to Tools
                        </Button>
                        <div>
                            <h1 className="text-2xl font-bold text-slate-800">
                                Tool Generator
                            </h1>
                            <p className="text-sm text-slate-600">
                                Convert your Python code to tools with AI
                            </p>
                        </div>
                    </div>

                    <div className="flex bg-slate-100 p-1 rounded-lg">
                        <Button
                            size="sm"
                            variant={mode === "generate" ? "solid" : "light"}
                            color={mode === "generate" ? "primary" : "default"}
                            startContent={<FaMagic />}
                            onPress={() => dispatch(setMode("generate"))}
                        >
                            AI Generator
                        </Button>
                        <Button
                            size="sm"
                            variant={mode === "manual" ? "solid" : "light"}
                            color={mode === "manual" ? "primary" : "default"}
                            startContent={<FaCode />}
                            onPress={() => dispatch(setMode("manual"))}
                        >
                            Manual Entry
                        </Button>
                    </div>

                    {mode === "generate" && threadId && (
                        <div className="flex items-center gap-3">
                            <Button
                                size="sm"
                                variant="flat"
                                color="danger"
                                startContent={<FaTrash />}
                                onPress={() => {
                                    if (window.confirm("Are you sure you want to clear the chat history and reset the configuration?")) {
                                        dispatch(resetState());
                                        addToast({
                                            title: "Chat Cleared",
                                            description: "History and configuration have been reset.",
                                            color: "success"
                                        });
                                    }
                                }}
                            >
                                Clear Chat
                            </Button>
                            <div className="text-xs text-slate-500">
                                Thread ID: {threadId.slice(0, 8)}...
                            </div>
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
                                        Start a conversation to convert your Python code into tools.
                                        The AI will automatically populate the configuration form.
                                    </p>
                                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-left">
                                        <p className="text-sm text-slate-700 mb-2">
                                            <strong>Tip:</strong> You can:
                                        </p>
                                        <ul className="text-sm text-slate-600 list-disc list-inside space-y-1">
                                            <li>Paste Python code and ask to convert it to a tool</li>
                                            <li>Describe functionality and let AI generate the tool</li>
                                            <li>Review the generated tool in the "Manual Entry" tab</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="w-full max-w-6xl mx-auto space-y-5">
                                {messages.map((msg, idx) => (
                                    <div
                                        key={idx}
                                        className={`flex items-end ${msg.role === "user" ? "justify-end pr-6" : "justify-start"}`}
                                    >
                                        <div
                                            className={`relative space-y-1 p-3 sm:p-4 rounded-2xl text-sm shadow leading-snug w-fit max-w-2xl min-w-[9rem] ${msg.role === "user" ? "bg-blue-50 text-gray-900 rounded-br-none" : "bg-gray-100 text-gray-900 rounded-bl-none"}`}
                                        >
                                            <div className="whitespace-pre-wrap"><MarkdownRenderer>{msg.content}</MarkdownRenderer></div>
                                            
                                            {msg.role === "assistant" && msg.result && (
                                                <div className="pt-2">
                                                    <Button
                                                        size="sm"
                                                        color="primary"
                                                        variant="flat"
                                                        startContent={<FaCode />}
                                                        onPress={() => dispatch(selectMessageResult(msg.result!))}
                                                    >
                                                        Review & Edit Configuration
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}

                                {isLoading && (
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
                                    isDisabled={isLoading}
                                    className="flex-1"
                                />

                                <Button
                                    isDisabled={!inputText.trim() || isLoading}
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
                                onChange={(e) => dispatch(updateManualForm({ name: e.target.value }))}
                                isRequired
                            />
                            <Select
                                label="Type"
                                selectedKeys={[manualForm.type]}
                                onSelectionChange={(keys) => {
                                    const selected = Array.from(keys)[0] as "tool" | "workflow";
                                    if (selected) {
                                        dispatch(updateManualForm({ type: selected }));
                                    }
                                }}
                                isRequired
                            >
                                <SelectItem key="tool">Tool</SelectItem>
                                <SelectItem key="workflow">Workflow</SelectItem>
                            </Select>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                            <Input
                                label="Display Name"
                                placeholder="e.g. My Custom Tool"
                                value={manualForm.display_name}
                                onChange={(e) => dispatch(updateManualForm({ display_name: e.target.value }))}
                                isRequired
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input
                                label="Function Name"
                                placeholder="Entry point function name (default: main)"
                                value={manualForm.function_name}
                                onChange={(e) => dispatch(updateManualForm({ function_name: e.target.value }))}
                            />

                            <Select
                                label="Status"
                                selectedKeys={[manualForm.status || "approved"]}
                                onSelectionChange={(keys) => {
                                    const selected = Array.from(keys)[0] as "pending" | "approved" | "rejected";
                                    if (selected) {
                                        dispatch(updateManualForm({ status: selected }));
                                    }
                                }}
                            >
                                <SelectItem key="pending">Pending</SelectItem>
                                <SelectItem key="approved">Approved</SelectItem>
                                <SelectItem key="rejected">Rejected</SelectItem>
                            </Select>
                        </div>

                        <div className="flex flex-wrap gap-6 pt-2">
                            <Checkbox
                                isSelected={!!manualForm.is_background}
                                onValueChange={(isSelected) => dispatch(updateManualForm({ is_background: isSelected }))}
                            >
                                Run in Background (Celery)
                            </Checkbox>

                            <Checkbox
                                isSelected={!!manualForm.is_active}
                                onValueChange={(isSelected) => dispatch(updateManualForm({ is_active: isSelected }))}
                            >
                                Is Active
                            </Checkbox>
                        </div>

                        <Textarea
                            label="Description"
                            placeholder="Describe what this tool does (for LLM context)"
                            value={manualForm.description}
                            onChange={(e) => dispatch(updateManualForm({ description: e.target.value }))}
                            minRows={2}
                        />

                        <PythonCodeEditor
                            value={manualForm.code || ""}
                            onChange={(value: string) => dispatch(updateManualForm({ code: value }))}
                            metadata={{
                                isBackground: !!manualForm.is_background,
                                functionName: manualForm.function_name || "main",
                                type: manualForm.type
                            }}
                            height="500px"
                            showFormatButton={true}
                            showValidation={true}
                        />

                        <div className="flex justify-end pt-4 border-t border-slate-100">
                            <Button
                                color="primary"
                                startContent={<FiSave />}
                                onPress={handleSaveManual}
                                isLoading={createToolMutation.isPending}
                                isDisabled={!!hasValidationErrors}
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