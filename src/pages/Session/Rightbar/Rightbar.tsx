import { useAuth } from "@/hooks/useAuth";
import {
  selectActivePanel,
  setActivePanel,
  setIsUploading,
} from "@/redux/slices/sessionSlice";
import { useEffect } from "react";
import { FaTools } from "react-icons/fa";
import { FiCpu, FiFolder, FiPaperclip } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import FilePanel from "./FilePanel/FilePanel";
import LLMSelectPanel from "./LLMSelectPanel/LLMSelectPanel";
import ToolsPanel from "./ToolsPanel/ToolsPanel";
import UploadPanel from "./UploadPanel/UploadPanel";

interface RightbarProps {
  createNewSession: (text: string) => Promise<void>;
  isStreaming: boolean;
  isLoading: boolean;
}

const Rightbar: React.FC<RightbarProps> = ({
  createNewSession,
  isLoading,
  isStreaming,
}) => {
  const baseClasses =
    "cursor-pointer w-9 h-9 rounded-full shadow flex items-center justify-center transition-colors";
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();

  const activePanel = useSelector(selectActivePanel);
  const dispatch = useDispatch();

  // Reset UI when auth changes
  useEffect(() => {
    if (!isAuthenticated) {
      dispatch(setIsUploading(false));
    }
  }, [isAuthenticated]);

  const disableUploadButton = isLoading || isStreaming || !isAuthenticated;

  return (
    <>
      {/* Right panels */}
      {isAuthenticated && sessionId && activePanel === "files" && (
        <FilePanel />
      )}

      {isAuthenticated && activePanel === "upload" && (
        <UploadPanel
          onClose={() => dispatch(setActivePanel(null))}
        />
      )}

      {isAuthenticated && activePanel === "library" && <ToolsPanel />}

      {isAuthenticated && activePanel === "llm_select" && <LLMSelectPanel />}

      <aside className="w-14 flex-shrink-0 h-full bg-white border-l border-gray-200 p-3 flex flex-col items-center gap-3">
        {isAuthenticated && sessionId && (
          <button
            onClick={() => dispatch(setActivePanel("files"))}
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
            if (disableUploadButton) return;
            if (!sessionId) await createNewSession("");
            dispatch(setActivePanel("upload"));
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
        </button>

        {isAuthenticated && sessionId && (
          <button
            onClick={() => dispatch(setActivePanel("library"))}
            className={`${baseClasses} ${activePanel === "library"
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
            onClick={() => dispatch(setActivePanel("llm_select"))}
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
    </>
  );
};

export default Rightbar;
