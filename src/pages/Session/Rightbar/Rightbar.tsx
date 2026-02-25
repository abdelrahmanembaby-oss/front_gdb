import { useAuth } from "@/hooks/useAuth";
import {
  selectActivePanel,
  setActivePanel,
  setIsUploading,
} from "@/redux/slices/sessionSlice";
import { lazy, Suspense, useEffect } from "react";
import { FiDatabase, FiFolder, FiPaperclip, FiTool } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";

const FilePanel = lazy(() => import("./FilePanel/FilePanel"));
const LLMSelectPanel = lazy(() => import("./LLMSelectPanel/LLMSelectPanel"));
const ToolsPanel = lazy(() => import("./ToolsPanel/ToolsPanel"));
const UploadPanel = lazy(() => import("./UploadPanel/UploadPanel"));

interface RightbarProps {
  isStreaming: boolean;
  isLoading: boolean;
}

const Rightbar: React.FC<RightbarProps> = ({
  isLoading,
  isStreaming,
}) => {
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

  const disableUploadButton = isLoading || isStreaming || !isAuthenticated || !sessionId;

  // Exact styling from the image: Rounded square (squircle), shadow, white bg for inactive
  const buttonBase =
    "cursor-pointer group flex items-center justify-center w-10 h-10 rounded-2xl transition-all duration-200 shadow-sm border border-transparent";

  const inactiveClass =
    "bg-white text-slate-500 border-gray-100 hover:border-gray-200 hover:shadow-md hover:text-slate-700";

  const activeClass =
    "bg-[#2C798C] text-white shadow-md ring-2 ring-offset-2 ring-[#2C798C]/20"; // Teal active state

  return (
    <>
      {/* Right panels */}
      <Suspense fallback={<div className="w-80 h-full bg-white border-l border-gray-200 animate-pulse" />}>
        {isAuthenticated && sessionId && activePanel === "files" && (
          <FilePanel />
        )}

        {isAuthenticated && sessionId && activePanel === "upload" && (
          <UploadPanel
            onClose={() => dispatch(setActivePanel(null))}
          />
        )}

        {isAuthenticated && sessionId && activePanel === "library" && <ToolsPanel />}

        {isAuthenticated && sessionId && activePanel === "llm_select" && <LLMSelectPanel />}
      </Suspense>

      {/* Sidebar Container */}
      <aside className="w-14 flex-shrink-0 h-full bg-gray-50/50 border-l border-gray-200 py-6 flex flex-col items-center gap-5 z-20">

        {isAuthenticated && sessionId && (
          <button
            onClick={() => dispatch(setActivePanel("files"))}
            className={`${buttonBase} ${activePanel === "files" ? activeClass : inactiveClass
              }`}
            title="Data Catalog"
          >
            <FiFolder size={16} strokeWidth={activePanel === "files" ? 2.5 : 2} />
          </button>
        )}

        <button
          onClick={async () => {
            if (disableUploadButton) return;
            dispatch(setActivePanel("upload"));
          }}
          className={`${buttonBase} ${disableUploadButton
            ? "bg-gray-100 text-gray-300 shadow-none cursor-not-allowed"
            : activePanel === "upload"
              ? activeClass
              : inactiveClass
            }`}
          title="Upload Files"
          disabled={disableUploadButton}
        >
          <FiPaperclip size={16} strokeWidth={activePanel === "upload" ? 2.5 : 2} />
        </button>

        {isAuthenticated && sessionId && (
          <button
            onClick={() => dispatch(setActivePanel("library"))}
            className={`${buttonBase} ${activePanel === "library" ? activeClass : inactiveClass
              }`}
            title="Tools Library"
          >
            <FiTool size={16} strokeWidth={activePanel === "library" ? 2.5 : 2} />
          </button>
        )}

        {isAuthenticated && sessionId && (
          <button
            onClick={() => dispatch(setActivePanel("llm_select"))}
            className={`${buttonBase} ${activePanel === "llm_select" ? activeClass : inactiveClass
              }`}
            title="Model Selection"
          >
            <FiDatabase size={16} strokeWidth={activePanel === "llm_select" ? 2.5 : 2} />
          </button>
        )}
      </aside>
    </>
  );
};

export default Rightbar;