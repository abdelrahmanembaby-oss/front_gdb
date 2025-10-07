import { FiCpu, FiFolder, FiPaperclip, FiSettings } from "react-icons/fi";
import { useParams } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import type { PanelType } from "../../../types/PanelType";
import { FaTools } from "react-icons/fa";

interface RightbarProps {
    togglePanel: (panel: PanelType) => void;
    activePanel: PanelType | null;
    createNewSession: (text: string) => Promise<void>;
    isUploading: boolean;
    isStreaming: boolean;
    isLoading: boolean;
}

const Rightbar: React.FC<RightbarProps> = ({
    togglePanel,
    activePanel,
    createNewSession,
    isLoading,
    isStreaming,
}) => {
    const baseClasses =
        "cursor-pointer w-9 h-9 rounded-full shadow flex items-center justify-center transition-colors";
    const { id: sessionId } = useParams<{ id: string }>();
    const { isAuthenticated } = useAuth();

    const disableUploadButton = isLoading || isStreaming;

    return (
        <aside className="w-14 h-full bg-white shadow-lg border-l border-gray-200 p-3 flex flex-col items-center gap-3">
            {isAuthenticated && sessionId && (
                <button
                    onClick={() => togglePanel("files")}
                    className={`${baseClasses} ${activePanel === "files"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                        }`}
                    title="Show Uploaded Files"
                >
                    <FiFolder size={16} />
                </button>
            )}
            <button
                onClick={async () => {
                    if (disableUploadButton) return; // prevent click if disabled
                    if (!sessionId) {
                        await createNewSession("");
                    }
                    togglePanel("upload");
                }}
                className={`${baseClasses} ${disableUploadButton
                    ? "bg-gray-400 text-gray-200 cursor-not-allowed"
                    : activePanel === "upload"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                    }`}
                title="Open Upload Panel"
                disabled={disableUploadButton}
            >
                <FiPaperclip size={16} />
            </button>{" "}
            {isAuthenticated && sessionId && (
                <button
                    onClick={() => togglePanel("tools")}
                    className={`${baseClasses} ${activePanel === "tools"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                        }`}
                    title="Tools Library"
                >
                    <FaTools size={16} />
                </button>
            )}
            {isAuthenticated && sessionId && (
                <button
                    onClick={() => togglePanel("llm_select")}
                    className={`${baseClasses} ${activePanel === "llm_select"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-600 text-white hover:bg-gray-700"
                        }`}
                    title="Select LLM Model"
                >
                    <FiCpu size={16} />
                </button>
            )}
        </aside>
    );
};

export default Rightbar;
