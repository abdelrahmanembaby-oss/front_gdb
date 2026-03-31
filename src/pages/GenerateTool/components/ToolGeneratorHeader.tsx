import { Button, useDisclosure } from "@heroui/react";
import { FaArrowLeft, FaHome, FaTrash } from "react-icons/fa";
import { FiSave } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { ConfirmationModal } from "../../../components/ConfirmationModal";

interface ToolGeneratorHeaderProps {
    threadId: string | null;
    isSaving: boolean;
    hasValidationErrors: boolean;
    onSave: () => void;
    onClearChat: () => void;
}

export const ToolGeneratorHeader = ({
    threadId,
    isSaving,
    hasValidationErrors,
    onSave,
    onClearChat
}: ToolGeneratorHeaderProps) => {
    const navigate = useNavigate();
    const { isOpen, onOpen, onClose } = useDisclosure();

    return (
        <>
            <header className="bg-white border-b border-slate-200 px-8 py-3 flex-shrink-0 z-30">
                <div className="max-w-[1800px] mx-auto flex items-center justify-between">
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
                            onPress={() => navigate("/admindashboard/tools")}
                            variant="flat"
                            size="sm"
                            className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
                        >
                            Back to Tools
                        </Button>
                        <div>
                            <h1 className="text-xl font-bold text-slate-800">
                                Tool Co-pilot
                            </h1>
                            <p className="text-xs text-slate-500">
                                Build and refine tools with AI assistance
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        {threadId && (
                            <div className="flex items-center gap-3">
                                <Button
                                    size="sm"
                                    variant="light"
                                    color="danger"
                                    startContent={<FaTrash />}
                                    onPress={onOpen}
                                >
                                    Clear Chat
                                </Button>
                                <div className="text-xs text-slate-500">
                                    Thread ID: {threadId.slice(0, 8)}...
                                </div>
                            </div>
                        )}
                        <Button
                            color="primary"
                            startContent={<FiSave />}
                            onPress={onSave}
                            isLoading={isSaving}
                            isDisabled={hasValidationErrors}
                            size="md"
                            className="font-semibold shadow-md"
                        >
                            Save Tool
                        </Button>
                    </div>
                </div>
            </header>

            <ConfirmationModal
                isOpen={isOpen}
                onClose={onClose}
                onConfirm={() => {
                    onClearChat();
                    onClose();
                }}
                title="Clear Chat History"
                message="Are you sure you want to clear the chat history and reset the configuration? This action cannot be undone."
                confirmLabel="Clear Everything"
                confirmColor="danger"
            />
        </>
    );
};
