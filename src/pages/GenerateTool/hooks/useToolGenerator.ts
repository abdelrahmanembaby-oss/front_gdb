import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { addToast } from "@heroui/react";
import api from "../../../axios/Axios";
import type { RootState } from "../../../redux/store";
import {
    addMessage,
    setThreadId,
    updateManualForm,
    applyGeneratedResult,
    setLoading,
    resetState
} from "../../../redux/slices/toolGenerationSlice";
import type { ToolCreateRequest, ToolGenerationRequest, ToolGenerationResponse } from "../../../types/api.types";
import { usePythonCodeValidation } from "../../../components/PythonCodeEditor";

export const TEMPLATES = {
    basic: `from app.sdk import context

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

export function useToolGenerator(onResultApplied?: () => void) {
    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch();
    
    const { messages, threadId, manualForm, isLoading } = useSelector(
        (state: RootState) => state.toolGeneration
    );

    const [inputText, setInputText] = useState("");
    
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
            onResultApplied?.();
        }
    };

    // Initial load from state
    useEffect(() => {
        const state = location.state as { code?: string; description?: string } | null;
        if (!state?.code) return;

        const { code, description } = state;
        const initialPrompt = `Please create a tool from this Python code:\n\n\`\`\`python\n${code}\n\`\`\`\n\n${description ? `Description: ${description}` : ""}`;
        
        setInputText(initialPrompt);

        dispatch(updateManualForm({
            code: code,
            description: description || manualForm.description
        }));

        // Clear state to prevent re-triggering on subsequent renders
        navigate(location.pathname, { replace: true, state: {} });
        
        // Use a timeout to ensure state update and navigation are processed before scrolling
        const timer = setTimeout(() => {
            onResultApplied?.();
        }, 100);

        return () => clearTimeout(timer);
    }, [location.state, dispatch, navigate, location.pathname, onResultApplied]);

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
            
            if (data.result.code) {
                 addToast({
                    title: "AI Updated Form",
                    description: "The tool configuration has been updated based on the AI response.",
                    color: "success"
                });
                onResultApplied?.();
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
            navigate("/admindashboard/tools");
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
        dispatch(addMessage({ role: "user", content: inputText, timestamp: Date.now() }));
        dispatch(setLoading(true));
        generateToolMutation.mutate(inputText);
        setInputText("");
    };

    const handleSaveTool = () => {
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

    const handleClearChat = () => {
        dispatch(resetState());
        addToast({
            title: "Session Reset",
            color: "success"
        });
    };

    return {
        messages,
        threadId,
        manualForm,
        isLoading,
        inputText,
        setInputText,
        hasValidationErrors,
        isSaving: createToolMutation.isPending,
        handleTemplateSelect,
        handleSend,
        handleSaveTool,
        handleClearChat
    };
}
