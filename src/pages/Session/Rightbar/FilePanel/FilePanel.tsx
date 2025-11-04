import {
  addToast,
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FiX } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { ConfirmationModal } from "../../../../components/ConfirmationModal";
import { useAuth } from "../../../../hooks/useAuth";
import { selectSelectedLayers } from "../../../../redux/slices/mapSlice";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { filterToPrimaryFiles } from "../../../../utils/files";
import { FileSection } from "./FileSection";
import TableModal from "./TableModal";
import TemporayFiles from "./TemporayFiles/TemporayFiles";
import { useFileDownload } from "./hooks/useFileDownload";
import { useFileOperations } from "./hooks/useFileOperations";

const FilePanel = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);

  const dispatch = useDispatch();
  const { isAuthenticated } = useAuth();

  const [selectedTableFile, setSelectedTableFile] =
    useState<SessionFile | null>(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);

  // 🔹 Delete confirmation modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<SessionFile | null>(null);

  const { triggerDownload } = useFileDownload();

  const { handleDelete: deleteFile, handleMakePermanent } = useFileOperations(
    sessionId,
    selectedLayers
  );

  const {
    data: allFiles = [],
    isLoading,
    isFetching,
  } = useQuery<SessionFile[]>({
    queryKey: ["allFiles", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId },
      });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const {
    data: allMapConfigs = [],
    isLoading: isLoadingMaps,
    isFetching: isFetchingMaps,
  } = useQuery<MapConfig[]>({
    queryKey: ["thematicMaps", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const { data } = await api.get("/visualizations/maps/all-configs", {
        params: { session_id: sessionId },
      });
      return data?.maps || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  // Storage usage query
  const { data: storageUsage, isLoading: isLoadingStorage } = useQuery<{
    total_bytes: number;
    total_size: string;
    session_count: number;
    max_storage_gb: number;
  }>({
    queryKey: ["storageUsage"],
    queryFn: async () => {
      const { data } = await api.get("/files/storage/usage");
      return data;
    },
    enabled: isAuthenticated,
    refetchOnWindowFocus: false,
    staleTime: 30000, // Cache for 30 seconds
  });
  // Filter permanent (non-temp) files
  const permanentFiles = allFiles.filter(
    (file: SessionFile) => file.is_temp === false
  );

  // Split permanent files by is_user_uploaded
  const uploadedFiles = permanentFiles.filter(
    (file: SessionFile) => file.is_user_uploaded === true
  );
  const outputFiles = permanentFiles.filter(
    (file: SessionFile) => file.is_user_uploaded === false
  );

  // Split map configs by is_permanent
  const permanentMapConfigs = allMapConfigs.filter(
    (map: MapConfig) => map.is_permanent === true
  );
  const tempMapConfigs = allMapConfigs.filter(
    (map: MapConfig) => map.is_permanent === false
  );
  // 🔸 Open delete confirmation modal
  const openDeleteModal = (file: SessionFile) => {
    setFileToDelete(file);
    setDeleteModalOpen(true);
  };

  const queryClient = useQueryClient();

  // 🔸 Confirm deletion
  const confirmDelete = async () => {
    if (!fileToDelete) return;
    await deleteFile(fileToDelete);
    setDeleteModalOpen(false);
    setFileToDelete(null);
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        const rootKey = key[0];
        const sessionMatch = key[1] === sessionId;
        const fileMatch = key[2] === fileToDelete.name;
        return (
          sessionMatch &&
          fileMatch &&
          ["cog-info", "cog-statistics"].includes(rootKey)
        );
      },
    });
    // Invalidate storage usage to refresh after deletion
    queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
  };

  // 🔸 Cancel deletion
  const cancelDelete = () => {
    setDeleteModalOpen(false);
    setFileToDelete(null);
  };

  const handleViewTable = (file: SessionFile) => {
    setSelectedTableFile(file);
    setIsTableModalOpen(true);
  };

  const closeTableModal = () => {
    setSelectedTableFile(null);
    setIsTableModalOpen(false);
  };

  // 🔸 Make map config permanent
  const handleMakeMapPermanent = async (mapConfig: MapConfig) => {
    try {
      // Call API to mark map config as permanent
      await api.patch(
        `/visualizations/maps/config/${mapConfig.id}/make-permanent`,
        {},
        { params: { session_id: sessionId } }
      );

      // Invalidate queries to refresh the list
      await queryClient.invalidateQueries({
        queryKey: ["thematicMaps", sessionId],
      });

      addToast({
        title: `Map "${mapConfig.name}" made permanent`,
        color: "success",
      });
    } catch (err) {
      console.error("Failed to make map permanent:", err);
      addToast({
        title: `Failed to make map permanent`,
        color: "danger",
      });
    }
  };

  // Calculate storage percentage (10GB limit)
  const STORAGE_LIMIT_GB = storageUsage?.max_storage_gb || 10;
  const STORAGE_LIMIT_BYTES = STORAGE_LIMIT_GB * 1024 * 1024 * 1024;
  const storagePercentage = storageUsage
    ? (storageUsage.total_bytes / STORAGE_LIMIT_BYTES) * 100
    : 0;
  const isStorageExceeded = storageUsage
    ? storageUsage.total_bytes >= STORAGE_LIMIT_BYTES
    : false;

  // Determine color based on usage
  const getStorageColor = () => {
    if (isStorageExceeded) return "bg-red-600";
    if (storagePercentage >= 90) return "bg-red-500";
    if (storagePercentage >= 75) return "bg-orange-500";
    if (storagePercentage >= 50) return "bg-yellow-500";
    return "bg-blue-500";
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
          {/* Uploaded Files Section */}
          <FileSection
            title="Uploaded Files"
            files={filterToPrimaryFiles(uploadedFiles)}
            isLoading={
              isLoading || isFetching || isLoadingMaps || isFetchingMaps
            }
            onViewTable={handleViewTable}
            onDownload={(file) => triggerDownload(file.name, sessionId)}
            onDelete={openDeleteModal}
          />

          {/* Output Files Section */}
          <FileSection
            title="Output Files"
            files={filterToPrimaryFiles(outputFiles)}
            mapConfigs={permanentMapConfigs}
            isLoading={
              isLoading || isFetching || isLoadingMaps || isFetchingMaps
            }
            onViewTable={handleViewTable}
            onDownload={(file) => triggerDownload(file.name, sessionId)}
            onDelete={openDeleteModal}
          />

          {/* Temporary Files Section */}
          <TemporayFiles
            onViewTable={handleViewTable}
            onMakePermanent={handleMakePermanent}
            onDownload={(file) => triggerDownload(file.name, sessionId)}
            onDelete={openDeleteModal}
            onMakeMapPermanent={handleMakeMapPermanent}
            tempMapConfigs={tempMapConfigs}
          />
        </div>

        {/* Storage Usage Indicator - Fixed at bottom */}
        {!isLoadingStorage && storageUsage && (
          <div
            className={`border-t p-3 sticky bottom-0 transition-all duration-300 ${isStorageExceeded
              ? "bg-red-50 border-red-200"
              : "bg-gray-50 border-gray-200"
              }`}
          >
            {isStorageExceeded && (
              <div className="mb-2 p-2 bg-red-100 border border-red-300 rounded-md">
                <p className="text-xs font-semibold text-red-800">
                  ⚠️ You have exceeded your storage limit
                </p>
              </div>
            )}
            <div className="mb-1.5 flex justify-between items-center">
              <span
                className={`text-xs font-medium ${isStorageExceeded ? "text-red-700" : "text-gray-700"
                  }`}
              >
                Storage
              </span>
              <span
                className={`text-xs ${isStorageExceeded
                  ? "text-red-700 font-semibold"
                  : "text-gray-600"
                  }`}
              >
                {storageUsage.total_size} of {STORAGE_LIMIT_GB} GB used
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
              <div
                className={`h-full ${getStorageColor()} transition-all duration-300`}
                style={{ width: `${Math.min(storagePercentage, 100)}%` }}
              />
            </div>
          </div>
        )}

        <TableModal
          file={selectedTableFile}
          isOpen={isTableModalOpen}
          onClose={closeTableModal}
        />
      </div>
      {/* 🧱 Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={deleteModalOpen}
        onClose={cancelDelete}
        onConfirm={confirmDelete}
        itemName={fileToDelete?.name}
      />
    </>
  );
};

export default FilePanel;
