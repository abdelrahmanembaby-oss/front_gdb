import { useRef, useEffect } from "react";
import { Button, Textarea } from "@heroui/react";
import { FaMagic, FaCode } from "react-icons/fa";
import { FiSend } from "react-icons/fi";
import { MarkdownRenderer } from "../../../components/MarkdownRenderer";
import ThreeDotsLoading from "../../../components/ThreeDotsLoading";
import { type ToolGenerationMessage } from "../../../redux/slices/toolGenerationSlice";
import type { ToolGenerationResult } from "../../../types/api.types";

interface AiAssistantSidebarProps {
    messages: ToolGenerationMessage[];
    isLoading: boolean;
    inputText: string;
    setInputText: (text: string) => void;
    onSend: () => void;
    onApplyRevision: (result: ToolGenerationResult) => void;
}

export const AiAssistantSidebar = ({
    messages,
    isLoading,
    inputText,
    setInputText,
    onSend,
    onApplyRevision
}: AiAssistantSidebarProps) => {
    const bottomRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSend();
        }
    };

    return (
        <aside className="h-full flex flex-col bg-slate-100/50 border-r border-slate-200 flex-shrink-0 relative z-20">
            <div className="p-4 border-b border-slate-200 bg-white/50 backdrop-blur-sm flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                    <FaMagic className="text-blue-500" /> AI Assistant
                </span>
                {isLoading && <ThreeDotsLoading />}
            </div>

            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
                {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-4">
                        <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-4">
                            <FaMagic className="text-2xl text-blue-500" />
                        </div>
                        <h3 className="font-bold text-slate-800">Start Generating</h3>
                        <p className="text-xs text-slate-500 mt-2 max-w-[200px]">
                            Describe your tool or paste code to begin. AI will populate the form for you.
                        </p>
                    </div>
                ) : (
                    messages.map((msg, idx) => (
                        <div
                            key={idx}
                            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                        >
                            <div
                                className={`max-w-[90%] p-3 rounded-2xl text-sm shadow-sm ${
                                    msg.role === "user" 
                                        ? "bg-blue-600 text-white rounded-tr-none" 
                                        : "bg-white text-slate-800 border border-slate-200 rounded-tl-none"
                                }`}
                            >
                                <div className={msg.role === "user" ? "whitespace-pre-wrap" : ""}>
                                    <MarkdownRenderer>{msg.content}</MarkdownRenderer>
                                </div>
                                
                                {msg.role === "assistant" && msg.result && (
                                    <div className="mt-3 pt-3 border-t border-slate-100">
                                        <Button
                                            size="sm"
                                            color="primary"
                                            variant="flat"
                                            fullWidth
                                            startContent={<FaCode />}
                                            onPress={() => onApplyRevision(msg.result!)}
                                            className="bg-blue-50 hover:bg-blue-100"
                                        >
                                            Apply this Version
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))
                )}
                <div ref={bottomRef} className="h-2" />
            </div>

            {/* Chat Input */}
            <div className="p-4 bg-white border-t border-slate-200">
                <div className="relative flex items-end gap-2">
                    <Textarea
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask AI to refine or create..."
                        minRows={1}
                        maxRows={6}
                        isDisabled={isLoading}
                        classNames={{
                            input: "text-sm",
                            inputWrapper: "bg-slate-50 hover:bg-slate-100 focus-within:!bg-white transition-all border-slate-200 shadow-none"
                        }}
                    />
                    <Button
                        isDisabled={!inputText.trim() || isLoading}
                        onPress={onSend}
                        isIconOnly
                        color="primary"
                        size="md"
                        className="mb-1 shadow-md"
                    >
                        <FiSend />
                    </Button>
                </div>
            </div>
        </aside>
    );
};
