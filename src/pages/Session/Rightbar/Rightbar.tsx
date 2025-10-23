import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { FaTools } from "react-icons/fa";
import { FiCpu, FiFolder, FiMap, FiPaperclip } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { useParams } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { setIsUploading } from "../../../redux/slices/sessionSlice";
import type { PanelType } from "../../../types/PanelType";
import type { UploadedFile } from "../../../types/UploadedFile";
import FilePanel from "./FilePanel/FilePanel";
import LLMSelectPanel from "./LLMSelectPanel/LLMSelectPanel";
import ThematicMaps from "./ThematicMaps/ThematicMaps";
import ToolsPanel from "./ToolsPanel/ToolsPanel";
import UploadPanel from "./UploadPanel/UploadPanel";

interface RightbarProps {
  togglePanel: (panel: PanelType) => void;
  activePanel: PanelType | null;
  createNewSession: (text: string) => Promise<void>;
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
  const queryClient = useQueryClient();
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);

  const dispatch = useDispatch();

  // Reset UI when auth changes
  useEffect(() => {
    if (!isAuthenticated) {
      setUploadedFiles([]);
      dispatch(setIsUploading(false));
    }
  }, [isAuthenticated]);

  useEffect(() => {
    togglePanel(null);
  }, [sessionId]);

  const disableUploadButton = isLoading || isStreaming || !isAuthenticated;

  const invalidateFileQueries = useCallback(() => {
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === sessionId;
        return sessionMatch && ["files", "tempFiles"].includes(rootKey);
      },
    });
  }, [queryClient, sessionId]);

  const handleFilesUploaded = useCallback(() => {
    invalidateFileQueries();
  }, [invalidateFileQueries]);

  return (
    <>
      {/* Right panels */}
      {isAuthenticated && sessionId && activePanel === "files" && (
        <FilePanel
          onFileListUpdate={setUploadedFiles}
          togglePanel={togglePanel}
        />
      )}

      {isAuthenticated && sessionId && activePanel === "thematic_maps" && (
        <ThematicMaps togglePanel={togglePanel} />
      )}

      {isAuthenticated && activePanel === "upload" && (
        <UploadPanel
          onFilesUploaded={handleFilesUploaded}
          onClose={() => togglePanel(null)}
          existingFilenames={uploadedFiles.map((f) => f.name)}
        />
      )}

      {isAuthenticated && activePanel === "library" && (
        <ToolsPanel togglePanel={togglePanel} />
      )}
      {isAuthenticated && activePanel === "llm_select" && (
        <LLMSelectPanel togglePanel={togglePanel} />
      )}

      <aside className="w-14 flex-shrink-0 h-full bg-white border-l border-gray-200 p-3 flex flex-col items-center gap-3">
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

        {isAuthenticated && sessionId && (
          <button
            onClick={() => togglePanel("thematic_maps")}
            className={`${baseClasses} ${activePanel === "thematic_maps"
                ? "bg-blue-600 text-white"
                : "bg-slate-600 text-white hover:bg-gray-700"
              }`}
            title="Show Thematic Maps"
          >
            <FiMap size={16} />
          </button>
        )}
        <button
          onClick={async () => {
            if (disableUploadButton) return;
            if (!sessionId) await createNewSession("");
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
        </button>
        {isAuthenticated && sessionId && (
          <button
            onClick={() => togglePanel("library")}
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
    </>
  );
};

export default Rightbar;
