import {
  addToast,
  Input,
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FiSearch, FiX } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { ConfirmationModal } from "../../../../components/ConfirmationModal";
import { useAuth } from "../../../../hooks/useAuth";
import { selectSelectedLayers } from "../../../../redux/slices/mapSlice";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { filterToPrimaryFiles, getBasename } from "../../../../utils/files";
import { FileSection } from "./FileSection";
import { useFileDownload } from "./hooks/useFileDownload";
import { useFileOperations } from "./hooks/useFileOperations";
import TableModal from "./TableModal";
import TemporaryFilesHeader from "./TemporayFiles/TemporaryFilesHeader";
import TemporayFiles from "./TemporayFiles/TemporayFiles";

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

  // 🔹 Search state (shared for both sections)
  const [permanentSearchQuery, setPermanentSearchQuery] = useState("");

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

  // Filter permanent (non-temp) files
  const permanentFiles = allFiles.filter(
    (file: SessionFile) => file.is_temp === false
  );
  const hasTemporaryFiles = allFiles.some(
    (file: SessionFile) => file.is_temp === true
  );

  // Split map configs by is_permanent
  const permanentMapConfigs = allMapConfigs.filter(
    (map: MapConfig) => map.is_permanent === true
  );
  const tempMapConfigs = allMapConfigs.filter(
    (map: MapConfig) => map.is_permanent === false
  );
  const hasTemporaryItems = hasTemporaryFiles || tempMapConfigs.length > 0;

  // Filter permanent files and maps based on search query
  const filteredPermanentFiles = useMemo(() => {
    if (!permanentSearchQuery.trim()) {
      return filterToPrimaryFiles(permanentFiles);
    }
    const query = permanentSearchQuery.toLowerCase();
    return filterToPrimaryFiles(permanentFiles).filter((file: SessionFile) => {
      const fileName = file.name.toLowerCase();
      const baseName = getBasename(file.name).toLowerCase();
      return fileName.includes(query) || baseName.includes(query);
    });
  }, [permanentFiles, permanentSearchQuery]);

  const filteredPermanentMapConfigs = useMemo(() => {
    if (!permanentSearchQuery.trim()) {
      return permanentMapConfigs;
    }
    const query = permanentSearchQuery.toLowerCase();
    return permanentMapConfigs.filter((map: MapConfig) => {
      const mapName = map.name.toLowerCase();
      const datasetName = map.dataset.toLowerCase();
      return mapName.includes(query) || datasetName.includes(query);
    });
  }, [permanentMapConfigs, permanentSearchQuery]);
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

  const handleExportGdbLayer = async (
    gdbPath: string,
    layer: string,
    format: string
  ) => {
    if (!sessionId) return;
    try {
      const { data } = await api.post(
        "/files/gdb/export",
        {
          filename: gdbPath,
          layer,
          format,
        },
        {
          params: { session_id: sessionId },
        }
      );
      await queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
      await queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
      addToast({
        title: `Exported ${layer}`,
        description: `Saved as ${data?.filename ?? "new file"}`,
        color: "success",
      });
    } catch (err) {
      console.error("Failed to export GDB layer:", err);
      addToast({
        title: `Failed to export ${layer}`,
        color: "danger",
      });
    }
  };

  return (
    <>
      <div className="w-80 h-full bg-white border-l border-gray-200 shadow-sm flex flex-col transition-all duration-300 font-sans">
        {/* Header */}
        <div className="flex justify-between items-center py-4 px-5 bg-white">
          <h2 className="font-semibold text-gray-800 text-base">Data Catalog</h2>
          <button
            onClick={() => dispatch(setActivePanel(null))}
            className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition"
          >
            <FiX size={18} />
          </button>
        </div>

        {/* Top-level Search Bar */}
        <div className="px-5 pb-2">
          <Input
            size="sm"
            placeholder="Search files..."
            value={permanentSearchQuery}
            onValueChange={setPermanentSearchQuery}
            startContent={<FiSearch className="text-gray-400 ml-1" size={16} />}
            classNames={{
              input: "text-sm text-gray-700",
              inputWrapper: "h-10 bg-gray-50 border-1 border-gray-100 hover:bg-gray-100 focus-within:bg-white rounded-xl shadow-sm transition-all",
              innerWrapper: "gap-3",
            }}
          />
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Permanent Files Section - 50% height */}
          <div className="flex-1  flex flex-col overflow-hidden border-b border-gray-200">
            <div className="px-5 pt-2">
              <h3 className="text-sm font-semibold text-[#2C798C] mb-3">Permanent Files</h3>
            </div>
            <div className="flex-1 overflow-y-auto px-5 pb-4">
              <FileSection
                title=""
                files={filteredPermanentFiles}
                mapConfigs={filteredPermanentMapConfigs}
                isLoading={
                  isLoading || isFetching || isLoadingMaps || isFetchingMaps
                }
                searchQuery={permanentSearchQuery}
                onViewTable={handleViewTable}
                onDownload={(file) => triggerDownload(file.name, sessionId)}
                onDelete={openDeleteModal}
                onExportGdbLayer={handleExportGdbLayer}
              />
            </div>
          </div>

          {/* Temporary Files Section - 50% height */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-5 pt-2">
              <TemporaryFilesHeader hasTemporaryItems={hasTemporaryItems} />
            </div>
            <div className="flex-1 overflow-y-auto px-5 pb-4">
              <TemporayFiles
                searchQuery={permanentSearchQuery}
                onViewTable={handleViewTable}
                onMakePermanent={handleMakePermanent}
                onDownload={(file) => triggerDownload(file.name, sessionId)}
                onDelete={openDeleteModal}
                onMakeMapPermanent={handleMakeMapPermanent}
                tempMapConfigs={tempMapConfigs}
              />
            </div>
          </div>
        </div>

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
