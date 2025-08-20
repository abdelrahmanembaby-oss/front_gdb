import { useEffect, useState } from "react";
import FilePanel from "./components/FilePanel";
import InputBar from "./components/InputBar";
import MainContent from "./components/MainContent";
import MapPanel from "./components/MapPanel";
import Popup from "./components/Popup";
import Sidebar from "./components/Sidebar";
import TablePanel from "./components/TablePanel";
import TopBar from "./components/TopBar";
import UploadModal from "./components/Upload";
import "./index.css";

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

export interface ViewFile {
  filename: string;
  type: "map" | "table";
}

function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState<string>(
    "61ea9073-0038-4741-af33-0d3ac8f1a458"
  );
  const [fileRefreshTrigger, setFileRefreshTrigger] = useState<number>(0);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [filePanelCollapsed, setFilePanelCollapsed] = useState<boolean>(true);
  const [isMapPanelVisible, setMapPanelVisible] = useState<boolean>(false);
  const [isTablePanelVisible, setTablePanelVisible] = useState<boolean>(false);
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [uploadPanelCollapsed, setUploadPanelCollapsed] =
    useState<boolean>(true);
  const [duplicatePopup, setDuplicatePopup] = useState<string | null>(null);
  const [onContinueDuplicate, setOnContinueDuplicate] = useState<
    (() => void) | null
  >(null);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    // const id = uuidv4();
    // localStorage.setItem('griidai-session', id);
    // setSessionId(id);
    setMessages([]);
    setFileRefreshTrigger((prev) => prev + 1);
  }, []);

  const handleFilesUploaded = () => {
    setFileRefreshTrigger((prev) => prev + 1);
  };

  const handleQuerySent = () => {
    setFileRefreshTrigger((prev) => prev + 1);
  };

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
    <div className="app-container flex h-screen overflow-hidden">
      <Sidebar />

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

        <div className="sticky bottom-0 z-20 bg-white border-t border-gray-200">
          <InputBar
            messages={messages}
            setMessages={setMessages}
            sessionId={sessionId}
            onFilesUploaded={handleFilesUploaded}
            uploadedFiles={uploadedFiles}
            onOpenUploadModal={() => setUploadPanelCollapsed(false)}
            onSendQuery={handleQuerySent}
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
            className="w-10 h-10 bg-slate-600 border rounded-full shadow hover:bg-gray-100 flex items-center justify-center"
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
            className="w-10 h-10 bg-slate-600 text-white rounded-full shadow hover:bg-gray-100 flex items-center justify-center"
            title="Toggle Table Panel"
          >
            📋
          </button>
        </div>
      )}

      {isMapPanelVisible && <MapPanel sessionId={sessionId} />}
      {isTablePanelVisible && <TablePanel sessionId={sessionId} />}

      {showUploadModal && (
        <div className="absolute top-0 right-0 h-full w-80 z-40 shadow-lg border-l bg-white"></div>
      )}
      {uploadPanelCollapsed && (
        <div className="absolute right-4 top-56 w-10 flex justify-center z-30">
          <button
            onClick={() => setUploadPanelCollapsed(false)}
            className="w-10 h-10 bg-slate-200 text-white rounded-full shadow hover:bg-gray-100 flex items-center justify-center"
            title="Open Upload Panel"
          >
            📎
          </button>
        </div>
      )}
      {!uploadPanelCollapsed && (
        <UploadModal
          sessionId={sessionId}
          onFilesUploaded={handleFilesUploaded}
          onClose={() => setUploadPanelCollapsed(true)}
          existingFilenames={uploadedFiles.map((file) => file.name)}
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

export default App;
