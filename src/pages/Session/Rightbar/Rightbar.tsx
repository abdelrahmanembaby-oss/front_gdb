import React, { type Dispatch } from "react";
import FilePanel from "./FilePanel";
import TablePanel from "./TablePanel";

interface RightbarProps {
  sessionId: string;
  filePanelCollapsed: boolean;
  setFilePanelCollapsed: Dispatch<React.SetStateAction<boolean>>;
  setUploadedFiles: (files: any[]) => void;
  setMapPanelVisible: Dispatch<React.SetStateAction<boolean>>;
  setTablePanelVisible: Dispatch<React.SetStateAction<boolean>>;
  isTablePanelVisible: boolean;
  uploadPanelCollapsed: boolean;
  setUploadPanelCollapsed: (collapsed: boolean) => void;
}

const Rightbar: React.FC<RightbarProps> = ({
  sessionId,
  filePanelCollapsed,
  setFilePanelCollapsed,
  setUploadedFiles,
  setMapPanelVisible,
  setTablePanelVisible,
  isTablePanelVisible,
  uploadPanelCollapsed,
  setUploadPanelCollapsed,
}) => {
  return (
    <>
      <FilePanel
        sessionId={sessionId}
        onFileListUpdate={setUploadedFiles}
        collapsed={filePanelCollapsed}
        setCollapsed={setFilePanelCollapsed}
      />

      {filePanelCollapsed && (
        <div className="absolute right-7 top-32 w-10 flex justify-center z-30">
          <button
            onClick={() => setMapPanelVisible((prev) => !prev)}
            className="cursor-pointer w-10 h-10 bg-slate-600 border rounded-full shadow text-white hover:bg-gray-700 flex items-center justify-center"
            title="Toggle Map Panel"
          >
            🗺️
          </button>
        </div>
      )}

      {filePanelCollapsed && (
        <div className="absolute right-7 top-44 w-10 flex justify-center z-30">
          <button
            onClick={() => setTablePanelVisible((prev) => !prev)}
            className="cursor-pointer w-10 h-10 bg-slate-600 text-white rounded-full shadow hover:bg-gray-700 flex items-center justify-center"
            title="Toggle Table Panel"
          >
            📋
          </button>
        </div>
      )}

      <TablePanel
        isTablePanelVisible={isTablePanelVisible}
        setTablePanelVisible={setTablePanelVisible}
        sessionId={sessionId}
      />

      {uploadPanelCollapsed && (
        <div className="absolute right-7 top-56 w-10 flex justify-center z-30">
          <button
            onClick={() => setUploadPanelCollapsed(false)}
            className="cursor-pointer w-10 h-10 bg-slate-600 text-white rounded-full shadow hover:bg-gray-700 flex items-center justify-center"
            title="Open Upload Panel"
          >
            📎
          </button>
        </div>
      )}
    </>
  );
};

export default Rightbar;
