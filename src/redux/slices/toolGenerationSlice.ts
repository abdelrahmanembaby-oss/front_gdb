import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ToolCreateRequest, ToolGenerationResult } from "../../types/api.types";

export interface ToolGenerationMessage {
    role: "user" | "assistant";
    content: string;
    timestamp: number;
    result?: ToolGenerationResult; // Store the config generated in this turn
}

interface ToolGenerationState {
    messages: ToolGenerationMessage[];
    threadId: string | null;
    mode: "generate" | "manual";
    manualForm: ToolCreateRequest;
    isLoading: boolean;
}

const initialState: ToolGenerationState = {
    messages: [],
    threadId: null,
    mode: "generate",
    isLoading: false,
    manualForm: {
        name: "",
        display_name: "",
        type: "tool",
        description: "",
        code: "",
        function_name: "main",
        is_dynamic: true,
        is_background: false,
        is_active: true,
        category: "user",
        status: "approved"
    }
};

const toolGenerationSlice = createSlice({
    name: "toolGeneration",
    initialState,
    reducers: {
        setMessages: (state, action: PayloadAction<ToolGenerationMessage[]>) => {
            state.messages = action.payload;
        },
        addMessage: (state, action: PayloadAction<ToolGenerationMessage>) => {
            state.messages.push(action.payload);
        },
        setThreadId: (state, action: PayloadAction<string | null>) => {
            state.threadId = action.payload;
        },
        setMode: (state, action: PayloadAction<"generate" | "manual">) => {
            state.mode = action.payload;
        },
        updateManualForm: (state, action: PayloadAction<Partial<ToolCreateRequest>>) => {
            state.manualForm = { ...state.manualForm, ...action.payload };
        },
        applyGeneratedResult: (state, action: PayloadAction<ToolGenerationResult>) => {
            const result = action.payload;
            
            // 1. Add assistant message with the result attached
            const content = result.message || (result.code 
                ? "I've generated the tool configuration. You can review and edit it using the button below."
                : "I couldn't generate the code. Please provide more details.");
                
            state.messages.push({
                role: "assistant",
                content,
                timestamp: Date.now(),
                result // Attach the configuration to the message
            });

            // 2. Automatically populate the form with the latest successful result
            if (result.code) {
                state.manualForm = {
                    ...state.manualForm,
                    name: result.name || state.manualForm.name,
                    display_name: result.display_name || state.manualForm.display_name,
                    description: result.description || state.manualForm.description,
                    type: result.type,
                    is_background: result.is_background,
                    code: result.code,
                    function_name: result.function_name || "main",
                    category: result.category || "user",
                    is_active: result.is_active,
                    is_dynamic: result.is_dynamic
                };
            }
        },
        selectMessageResult: (state, action: PayloadAction<ToolGenerationResult>) => {
            const result = action.payload;
            state.manualForm = {
                ...state.manualForm,
                name: result.name || state.manualForm.name,
                display_name: result.display_name || state.manualForm.display_name,
                description: result.description || state.manualForm.description,
                type: result.type,
                is_background: result.is_background,
                code: result.code || state.manualForm.code,
                function_name: result.function_name || "main",
                category: result.category || "user",
                is_active: result.is_active,
                is_dynamic: result.is_dynamic
            };
            state.mode = "manual";
        },
        setLoading: (state, action: PayloadAction<boolean>) => {
            state.isLoading = action.payload;
        },
        resetState: () => initialState
    }
});

export const { 
    setMessages, 
    addMessage, 
    setThreadId, 
    setMode, 
    updateManualForm, 
    applyGeneratedResult,
    selectMessageResult,
    setLoading,
    resetState
} = toolGenerationSlice.actions;

export default toolGenerationSlice.reducer;