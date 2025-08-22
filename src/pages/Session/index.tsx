import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../../api/Axios";
import FilePanel from "../../components/FilePanel";
import InputBar from "../../components/InputBar";
import MainContent from "../../components/MainContent";
import MapPanel from "../../components/MapPanel";
import Popup from "../../components/Popup";
import Sidebar from "../../components/Sidebar";
import TablePanel from "../../components/TablePanel";
import TopBar from "../../components/TopBar";
import UploadModal from "../../components/Upload";
import type { LangChainMessage } from "../../types/LangchainMessage";
import { useAuth } from "../../context/AuthContext";

export interface Message {
  sender: "user" | "ai" | "map" | "table";
  content: string;
  raw?: any;
  filename?: string;
  htmlContent?: string;
  tableData?: any[];
  timestamp?: string;
}

export interface UploadedFile {
  name: string;
  url: string;
}

export default function Session() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();

  const [sessionId, setSessionId] = useState<string>(id ?? "");
  const [messages, setMessages] = useState<LangChainMessage[]>([]);
  const [fileRefreshTrigger, setFileRefreshTrigger] = useState<number>(0);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [filePanelCollapsed, setFilePanelCollapsed] = useState<boolean>(true);
  const [isMapPanelVisible, setMapPanelVisible] = useState<boolean>(false);
  const [isTablePanelVisible, setTablePanelVisible] = useState<boolean>(false);
  const [uploadPanelCollapsed, setUploadPanelCollapsed] = useState<boolean>(true);
  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);
  const [onContinueDuplicate, setOnContinueDuplicate] = useState<(() => void) | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      setUploadedFiles([]);
      setFileRefreshTrigger(0);
      setFilePanelCollapsed(true);
      setMapPanelVisible(false);
      setTablePanelVisible(false);
      setUploadPanelCollapsed(true);
      setDuplicatePopup(null);
      setOnContinueDuplicate(null);
      setIsUploading(false);
      return;
    }
    if (!sessionId) {
      setMessages([]);
      setUploadedFiles([]);
      setFileRefreshTrigger((p) => p + 1);
      return;
    }
    setMessages([]);
    setUploadedFiles([]);
    setFileRefreshTrigger((prev) => prev + 1);
    const fetchMessages = async () => {
      try {
        const res = await api.get<{ messages: LangChainMessage[] }>("/agent/messages", {
          params: { session_id: sessionId },
        });
        setMessages(res.data.messages || []);
      } catch (err) {
        console.error("Failed to fetch messages:", err);
      }
    };
    fetchMessages();
  }, [sessionId, isAuthenticated]);

  useEffect(() => {
    setSessionId(id ?? "");
  }, [id]);

  const handleFilesUploaded = () => setFileRefreshTrigger((prev) => prev + 1);

  const handleDuplicateConfirm = (message: string, onContinue: () => void) => {
    setDuplicatePopup(message);
    setOnContinueDuplicate(() => onContinue);
  };

  const handleContinueUpload = () => {
    if (onContinueDuplicate) onContinueDuplicate();
    setDuplicatePopup(null);
    setOnContinueDuplicate(null);
  };

  return (
    <div className="app-container flex h-screen overflow-hidden relative">
      <Sidebar setSessionId={setSessionId} />

      <div
        className={`main-panel relative flex flex-col flex-1 transition-all duration-300 ${
          filePanelCollapsed ? "" : "pr-72"
        } ${uploadPanelCollapsed ? "" : "pr-[22rem]"}`}
      >
        <div className="sticky top-0 z-20 bg-white shadow-sm">
          <TopBar />
        </div>

        <div className="flex-1 overflow-y-auto">
          <MainContent
            messages={messages}
            sessionId={sessionId}
            isFilePanelCollapsed={filePanelCollapsed}
          />
        </div>

        <div
          className={`sticky bottom-0 z-20 bg-white border-t border-gray-200 ${
            !isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
          }`}
        >
          <InputBar
            setMessages={setMessages}
            sessionId={sessionId}
            setSessionId={setSessionId}
            uploadedFiles={uploadedFiles}
            onFilesUploaded={handleFilesUploaded}
            onSendQuery={() => setFileRefreshTrigger((prev) => prev + 1)}
            isUploading={isUploading}
          />
        </div>
      </div>

      <FilePanel
        sessionId={sessionId}
        refreshTrigger={fileRefreshTrigger}
        onFileListUpdate={setUploadedFiles}
        collapsed={filePanelCollapsed}
        setCollapsed={setFilePanelCollapsed}
      />

      {filePanelCollapsed && (
        <div className="absolute right-4 top-32 w-10 flex justify-center z-30">
          <button
            onClick={() => setMapPanelVisible((prev) => !prev)}
            className="w-10 h-10 bg-slate-600 border rounded-full shadow text-white hover:bg-gray-700 flex items-center justify-center"
            title="Toggle Map Panel"
          >
            🗺️
          </button>
        </div>
      )}

      {filePanelCollapsed && (
        <div className="absolute right-4 top-44 w-10 flex justify-center z-30">
          <button
            onClick={() => setTablePanelVisible((prev) => !prev)}
            className="w-10 h-10 bg-slate-600 text-white rounded-full shadow hover:bg-gray-700 flex items-center justify-center"
            title="Toggle Table Panel"
          >
            📋
          </button>
        </div>
      )}

      {isMapPanelVisible && <MapPanel sessionId={sessionId} />}
      {isTablePanelVisible && <TablePanel sessionId={sessionId} />}

      {!uploadPanelCollapsed && (
        <UploadModal
          sessionId={sessionId}
          onFilesUploaded={handleFilesUploaded}
          onClose={() => setUploadPanelCollapsed(true)}
          existingFilenames={uploadedFiles.map((f) => f.name)}
          onDuplicateDetected={handleDuplicateConfirm}
          setIsUploading={setIsUploading}
        />
      )}

      {uploadPanelCollapsed && (
        <div className="absolute right-4 top-56 w-10 flex justify-center z-30">
          <button
            onClick={() => setUploadPanelCollapsed(false)}
            className="w-10 h-10 bg-slate-600 text-white rounded-full shadow hover:bg-gray-700 flex items-center justify-center"
            title="Open Upload Panel"
          >
            📎
          </button>
        </div>
      )}

      {duplicatePopup && (
        <Popup
          message={duplicatePopup}
          onConfirm={handleContinueUpload}
          onCancel={() => setDuplicatePopup(null)}
        />
      )}
    </div>
  );
}
