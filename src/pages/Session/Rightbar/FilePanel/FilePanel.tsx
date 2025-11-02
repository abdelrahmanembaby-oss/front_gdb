import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { FiX } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useAuth } from "../../../../hooks/useAuth";
import { selectSelectedLayers } from "../../../../redux/slices/mapSlice";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import type { UploadedFile } from "../../../../types/UploadedFile";
import { filterToPrimaryFiles } from "../../../../utils/files";
import { FileList } from "./FileList";
import { useFileDownload } from "./hooks/useFileDownload";
import { useFileOperations } from "./hooks/useFileOperations";
import TableModal from "./TableModal";
import TemporayFiles from "./TemporayFiles/TemporayFiles";

const FilePanel = () => {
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
    selectedLayers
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
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  // 🔸 Open delete confirmation modal
  const openDeleteModal = (filename: string, isTemp: boolean) => {
    setFileToDelete({ filename, isTemp });
    setDeleteModalOpen(true);
  };

  const queryClient = useQueryClient();

  // 🔸 Confirm deletion
  const confirmDelete = async () => {
    if (!fileToDelete) return;
    await deleteFile(fileToDelete.filename, fileToDelete.isTemp);
    clearProgress(fileToDelete.filename);
    setDeleteModalOpen(false);
    setFileToDelete(null);
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === sessionId;
        const fileMatch = key[2] === fileToDelete.filename;
        return sessionMatch && fileMatch && ["cog-bounds"].includes(rootKey);
      },
    });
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
            onClick={() => dispatch(setActivePanel(null))}
            className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
          >
            <FiX />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <FileList
            files={filterToPrimaryFiles(files)}
            isLoading={isLoading || isFetching}
            downloadProgress={downloadProgress}
            onViewTable={handleViewTable}
            onDownload={(filename) => triggerDownload(filename, sessionId)}
            onDelete={openDeleteModal}
          />

          <TemporayFiles
            onViewTable={handleViewTable}
            onMakePermanent={handleMakePermanent}
            onDownload={(filename) => triggerDownload(filename, sessionId)}
            onDelete={openDeleteModal}
          />
        </div>

        <TableModal
          file={selectedTableFile}
          isOpen={isTableModalOpen}
          onClose={closeTableModal}
        />
      </div>
      {/* 🧱 Delete Confirmation Modal */}
      <Modal size="md" isOpen={deleteModalOpen} onClose={cancelDelete}>
        <ModalContent className="w-full p-3">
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
