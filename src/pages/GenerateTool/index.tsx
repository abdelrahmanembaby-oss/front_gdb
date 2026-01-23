import { useCallback, useRef, useState } from "react";
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from "react-resizable-panels";
import { useToolGenerator } from "./hooks/useToolGenerator";
import { ToolGeneratorHeader } from "./components/ToolGeneratorHeader";
import { AiAssistantSidebar } from "./components/AiAssistantSidebar";
import { ToolConfigCanvas, type ToolConfigCanvasHandle } from "./components/ToolConfigCanvas";
import { useDispatch } from "react-redux";
import { selectMessageResult } from "../../redux/slices/toolGenerationSlice";
import type { ToolGenerationResult } from "../../types/api.types";

export default function GenerateTool() {
    const dispatch = useDispatch();
    const canvasRef = useRef<ToolConfigCanvasHandle>(null);

    const onResultApplied = useCallback(() => {
        // Callback when result is applied (AI generation or initial load)
        canvasRef.current?.scrollToTop();
    }, []);

    const {
        messages,
        threadId,
        manualForm,
        isLoading,
        inputText,
        setInputText,
        hasValidationErrors,
        isSaving,
        handleTemplateSelect,
        handleSend,
        handleSaveTool,
        handleClearChat
    } = useToolGenerator(onResultApplied);

    const handleApplyRevision = (result: ToolGenerationResult) => {
        dispatch(selectMessageResult(result));
        setTimeout(() => {
            canvasRef.current?.scrollToTop();
        }, 100);
    };

    const [sidebarSize, setSidebarSize] = useState(() => {
        const saved = localStorage.getItem("tool-copilot-layout");
        if (saved) {
            try {
                const layout = JSON.parse(saved);
                return layout.sidebar || 30;
            } catch (e) {
                return 30;
            }
        }
        return 30;
    });

    const onLayoutChanged = (layout: any) => {
        if (layout.sidebar) {
            localStorage.setItem("tool-copilot-layout", JSON.stringify({ sidebar: layout.sidebar }));
        }
    };

    return (
        <div className="flex flex-col h-screen bg-slate-50 overflow-hidden">
            <ToolGeneratorHeader 
                threadId={threadId}
                isSaving={isSaving}
                hasValidationErrors={hasValidationErrors}
                onSave={handleSaveTool}
                onClearChat={handleClearChat}
            />

            {/* Main Content: Resizable Split View */}
            <div className="flex-1 overflow-hidden relative">
                <PanelGroup direction="horizontal" onLayoutChanged={onLayoutChanged}>
                    {/* Left Sidebar: AI Chat */}
                    <Panel 
                        id="sidebar" 
                        defaultSize={`${sidebarSize}%`} 
                        minSize="20%"
                    >
                        <AiAssistantSidebar 
                            messages={messages}
                            isLoading={isLoading}
                            inputText={inputText}
                            setInputText={setInputText}
                            onSend={handleSend}
                            onApplyRevision={handleApplyRevision}
                        />
                    </Panel>

                    <PanelResizeHandle className="w-1 transition-colors bg-slate-200 hover:bg-slate-300 cursor-col-resize relative outline-none data-[dragging]:bg-slate-400 flex items-center justify-center">
                        <div className="flex flex-col gap-1 opacity-30">
                            <div className="w-0.5 h-0.5 bg-slate-600 rounded-full" />
                            <div className="w-0.5 h-0.5 bg-slate-600 rounded-full" />
                            <div className="w-0.5 h-0.5 bg-slate-600 rounded-full" />
                            <div className="w-0.5 h-0.5 bg-slate-600 rounded-full" />
                            <div className="w-0.5 h-0.5 bg-slate-600 rounded-full" />
                        </div>
                    </PanelResizeHandle>

                    {/* Right Area: Form & Editor */}
                    <Panel 
                        id="main" 
                        defaultSize={`${100 - sidebarSize}%`} 
                        minSize="40%"
                    >
                        <ToolConfigCanvas 
                            ref={canvasRef}
                            manualForm={manualForm}
                            onTemplateSelect={handleTemplateSelect}
                        />
                    </Panel>
                </PanelGroup>
            </div>
        </div>
    );
}