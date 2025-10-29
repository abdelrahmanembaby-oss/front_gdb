import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { FiX } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import {
  addLayer,
  removeLayer,
  selectSelectedLayers,
  setIsExpanded,
  setTargetLayerForFit,
} from "../../../../redux/slices/mapSlice";
import type { MapLayer } from "../../../../types/map.types";
import type { PanelType } from "../../../../types/PanelType";
import type { UploadedFile } from "../../../../types/UploadedFile";
import { rasterExtensions } from "../../../../utils/data";
import filterToPrimaryFiles from "../../../../utils/filterToPrimaryFiles";
import { FileList } from "./FileList";
import { useFileDownload } from "./hooks/useFileDownload";
import { useFileOperations } from "./hooks/useFileOperations";
import TableModal from "./TableModal";
import TemporaryFilesHeader from "./TemporaryFilesHeader";
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";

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

  // 🔹 Delete confirmation modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<{
    filename: string;
    isTemp: boolean;
  } | null>(null);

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
    const isRaster = rasterExtensions.some((ext) =>
      file.name.toLowerCase().endsWith(ext)
    );

    const layerType: MapLayer["layerType"] = isRaster ? "raster" : "vector";

    const isCurrentlySelected = selectedLayers.some(
      (f) => f.name === file.name && f.layerType === layerType
    );

    if (isCurrentlySelected) {
      dispatch(removeLayer({ name: file.name, layerType }));
      dispatch(setTargetLayerForFit(null));
    } else {
      dispatch(addLayer({ name: file.name, layerType }));
      dispatch(setIsExpanded(true));
      dispatch(
        setTargetLayerForFit({
          name: file.name,
          layerType,
        })
      );
    }
  };

  // 🔸 Open delete confirmation modal
  const openDeleteModal = (filename: string, isTemp: boolean) => {
    setFileToDelete({ filename, isTemp });
    setDeleteModalOpen(true);
  };

  // 🔸 Confirm deletion
  const confirmDelete = async () => {
    if (!fileToDelete) return;
    await deleteFile(fileToDelete.filename, fileToDelete.isTemp);
    clearProgress(fileToDelete.filename);
    setDeleteModalOpen(false);
    setFileToDelete(null);
  };

  // 🔸 Cancel deletion
  const cancelDelete = () => {
    setDeleteModalOpen(false);
    setFileToDelete(null);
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
    <>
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
            onMakePermanent={handleMakePermanent}
            onDownload={(filename) => triggerDownload(filename, sessionId)}
            onDelete={openDeleteModal} // 🔸 Hook into delete confirmation
          />

          <div className="mt-6">
            <TemporaryFilesHeader />
            <FileList
              files={filterToPrimaryFiles(tempFiles)}
              isLoading={loadingTempFiles}
              isTemp={true}
              selectedLayers={selectedLayers}
              downloadProgress={downloadProgress}
              onToggleSelection={toggleSelection}
              onViewTable={handleViewTable}
              onMakePermanent={handleMakePermanent}
              onDownload={(filename) => triggerDownload(filename, sessionId)}
              onDelete={openDeleteModal} // 🔸 Hook into delete confirmation
            />
          </div>
        </div>

        <TableModal
          file={selectedTableFile}
          isOpen={isTableModalOpen}
          onClose={closeTableModal}
        />
      </div>

      {/* 🧱 Delete Confirmation Modal */}
      <Modal isOpen={deleteModalOpen} onClose={cancelDelete}>
        <ModalContent className="max-w-sm w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Confirm Deletion</h3>
          </ModalHeader>
          <ModalBody>
            Are you sure you want to delete{" "}
            <strong>{fileToDelete?.filename}</strong>? This action cannot be
            undone.
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button onPress={cancelDelete}>Cancel</Button>
            <Button color="danger" onPress={confirmDelete}>
              Delete
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};

export default FilePanel;
