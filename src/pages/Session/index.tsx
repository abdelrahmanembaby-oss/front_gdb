import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import api from "../../api/Axios";
import Popup from "../../components/Popup";
import TopBar from "../../components/TopBar";
import { useAuth } from "../../context/AuthContext";
import type { LangChainMessage } from "../../types/LangchainMessage";
import ChatArea from "./ChatArea";
import InputBar from "./Rightbar/InputBar";
import Leftbar from "./Rightbar/Leftbar";
import MapPanel from "./Rightbar/MapPanel";
import Rightbar from "./Rightbar/Rightbar";
import UploadModal from "./Rightbar/Upload";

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
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const initialMessage: string | undefined = (location.state as any)
    ?.initialMessage;
  const [messages, setMessages] = useState<LangChainMessage[]>([]);
  const [fileRefreshTrigger, setFileRefreshTrigger] = useState<number>(0);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [filePanelCollapsed, setFilePanelCollapsed] = useState<boolean>(true);
  const [isMapPanelVisible, setMapPanelVisible] = useState<boolean>(false);
  const [isTablePanelVisible, setTablePanelVisible] = useState<boolean>(false);
  const [uploadPanelCollapsed, setUploadPanelCollapsed] =
    useState<boolean>(true);
  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);
  const [onContinueDuplicate, setOnContinueDuplicate] = useState<
    (() => void) | null
  >(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (initialMessage) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          content: initialMessage,
          additional_kwargs: { created_at: new Date().toISOString() },
          response_metadata: {},
          type: "human",
          name: null,
          example: false,
        },
      ]);

      window.history.replaceState({}, document.title);
    }
  }, [initialMessage]);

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
        const res = await api.get<{ messages: LangChainMessage[] }>(
          "/agent/messages",
          {
            params: { session_id: sessionId },
          }
        );
        setMessages(res.data.messages || []);
      } catch (err) {
        console.error("Failed to fetch messages:", err);
      }
    };
    fetchMessages();
  }, [sessionId, isAuthenticated]);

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
      <Leftbar />
      <div
        className={`main-panel relative flex flex-col flex-1 transition-all duration-300 ${filePanelCollapsed ? "" : "pr-72"
          } ${uploadPanelCollapsed ? "" : "pr-[22rem]"}`}
      >
        <div className="sticky top-0 z-20 bg-white shadow-sm">
          <TopBar />
        </div>

        <div className="flex-1 overflow-y-auto">
          <ChatArea
            sessionId={sessionId}
            messages={messages}
            isFilePanelCollapsed={filePanelCollapsed}
          />
        </div>

        <div
          className={`sticky bottom-0 z-20 bg-white border-t border-gray-200 ${!isAuthenticated ? "opacity-50 pointer-events-none select-none" : ""
            }`}
        >
          <InputBar
            setMessages={setMessages}
            sessionId={sessionId}
            uploadedFiles={uploadedFiles}
            onFilesUploaded={handleFilesUploaded}
            onSendQuery={() => setFileRefreshTrigger((prev) => prev + 1)}
            isUploading={isUploading}
          />
        </div>
      </div>

      {isAuthenticated && sessionId && (
        <Rightbar
          sessionId={sessionId}
          fileRefreshTrigger={fileRefreshTrigger}
          filePanelCollapsed={filePanelCollapsed}
          setFilePanelCollapsed={setFilePanelCollapsed}
          setUploadedFiles={setUploadedFiles}
          setMapPanelVisible={setMapPanelVisible}
          setTablePanelVisible={setTablePanelVisible}
          isTablePanelVisible={isTablePanelVisible}
          uploadPanelCollapsed={uploadPanelCollapsed}
          setUploadPanelCollapsed={setUploadPanelCollapsed}
        />
      )}

      {isMapPanelVisible && <MapPanel sessionId={sessionId} />}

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
