import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { FiX } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import HtmlMapPopup from "../../../../components/HtmlMapPopup";
import { useAuth } from "../../../../hooks/useAuth";
import {
  selectSelectedLayers,
  setIsExpanded,
  setSelectedLayers,
  setTargetLayerForFit,
} from "../../../../redux/slices/mapSlice";
import type { PanelType } from "../../../../types/PanelType";
import type { UploadedFile } from "../../../../types/UploadedFile";
import filterToPrimaryFiles from "../../../../utils/filterToPrimaryFiles";
import { FileList } from "./FileList";
import { useFileDownload } from "./hooks/useFileDownload";
import { useFileOperations } from "./hooks/useFileOperations";
import TableModal from "./TableModal";

interface FilePanelProps {
  onFileListUpdate: (files: UploadedFile[]) => void;
  togglePanel: (panel: PanelType) => void;
}

const FilePanel: React.FC<FilePanelProps> = ({
  onFileListUpdate,
  togglePanel,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const dispatch = useDispatch();
  const { isAuthenticated } = useAuth();

  const [selectedTableFile, setSelectedTableFile] =
    useState<UploadedFile | null>(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);
  const [selectedHtmlFile, setSelectedHtmlFile] = useState<UploadedFile | null>(
    null
  );

  const { downloadProgress, triggerDownload, clearProgress } =
    useFileDownload();

  const { handleDelete: deleteFile, handleMakePermanent } = useFileOperations(
    sessionId,
    selectedLayers,
    onFileListUpdate
  );

  const {
    data: files = [],
    isLoading,
    isFetching,
  } = useQuery<UploadedFile[]>({
    queryKey: ["files", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId },
      });
      onFileListUpdate(res.data.files || []);
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const { data: tempFiles = [], isLoading: loadingTempFiles } = useQuery({
    queryKey: ["tempFiles", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const { data } = await api.get("/files/tmp", {
        params: { session_id: sessionId },
      });
      return data?.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const toggleSelection = (file: UploadedFile) => {
    const isCurrentlySelected = selectedLayers.some(
      (f) => f.name === file.name
    );

    if (isCurrentlySelected) {
      const newSelected = selectedLayers.filter((f) => f.name !== file.name);
      dispatch(setSelectedLayers(newSelected));
      dispatch(setIsExpanded(!!newSelected.length));
      dispatch(setTargetLayerForFit(null));
    } else {
      const newSelected = [...selectedLayers, file];
      dispatch(setSelectedLayers(newSelected));
      dispatch(setIsExpanded(true));
      dispatch(setTargetLayerForFit(file.name));
    }
  };

  const handleDelete = async (filename: string, isTemp: boolean) => {
    await deleteFile(filename, isTemp);
    clearProgress(filename);
  };

  const handleViewTable = (file: UploadedFile) => {
    setSelectedTableFile(file);
    setIsTableModalOpen(true);
  };

  const closeTableModal = () => {
    setSelectedTableFile(null);
    setIsTableModalOpen(false);
  };

  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold">Data Catalog</h2>
        <button
          onClick={() => togglePanel(null)}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
        >
          <FiX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <FileList
          files={filterToPrimaryFiles(files)}
          isLoading={isLoading || isFetching}
          selectedLayers={selectedLayers}
          downloadProgress={downloadProgress}
          onToggleSelection={toggleSelection}
          onViewTable={handleViewTable}
          onViewMap={setSelectedHtmlFile}
          onMakePermanent={handleMakePermanent}
          onDownload={(filename) => triggerDownload(filename, sessionId)}
          onDelete={handleDelete}
        />

        <div className="mt-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            Temporary Files
          </h3>
          <FileList
            files={filterToPrimaryFiles(tempFiles)}
            isLoading={loadingTempFiles}
            isTemp={true}
            selectedLayers={selectedLayers}
            downloadProgress={downloadProgress}
            onToggleSelection={toggleSelection}
            onViewTable={handleViewTable}
            onViewMap={setSelectedHtmlFile}
            onMakePermanent={handleMakePermanent}
            onDownload={(filename) => triggerDownload(filename, sessionId)}
            onDelete={handleDelete}
          />
        </div>
      </div>

      <TableModal
        file={selectedTableFile}
        isOpen={isTableModalOpen}
        onClose={closeTableModal}
      />

      {selectedHtmlFile && (
        <HtmlMapPopup
          filename={selectedHtmlFile.name}
          onClose={() => setSelectedHtmlFile(null)}
        />
      )}
    </div>
  );
};

export default FilePanel;