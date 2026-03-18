import {
  addToast,
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FiSearch, FiX, FiFolder } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { ConfirmationModal } from "../../../../components/ConfirmationModal";
import { useAuth } from "../../../../hooks/useAuth";
import { selectSelectedLayers } from "../../../../redux/slices/mapSlice";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { filterToPrimaryFiles, getBasename, getStem } from "../../../../utils/files";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { FileSection } from "./FileSection";
import { useFileDownload } from "./hooks/useFileDownload";
import { useFileOperations } from "./hooks/useFileOperations";
import TableModal from "./TableModal";
import MetadataModal from "./MetadataModal";
import TemporaryFilesHeader from "./TemporayFiles/TemporaryFilesHeader";
import TemporayFiles from "./TemporayFiles/TemporayFiles";

const FilePanel = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);

  const dispatch = useDispatch();
  const { isAuthenticated } = useAuth();
  
  const { data: supportedFormats = {} } = useSupportedFormats();

  const [selectedTableFile, setSelectedTableFile] =
    useState<SessionFile | null>(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);

  const [selectedMetadataFile, setSelectedMetadataFile] =
    useState<SessionFile | null>(null);
  const [isMetadataModalOpen, setIsMetadataModalOpen] = useState(false);

  // 🔹 Delete confirmation modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<SessionFile | null>(null);

  // 🔹 Rename modal
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [fileToRename, setFileToRename] = useState<SessionFile | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [fileToDownload, setFileToDownload] = useState<SessionFile | null>(null);

  // 🔹 Search state (shared for both sections)
  const [permanentSearchQuery, setPermanentSearchQuery] = useState("");
  const queryClient = useQueryClient();

  const { triggerDownload } = useFileDownload();

  const { handleDelete: deleteFile, handleMakePermanent, handleRename } = useFileOperations(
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

  // 🔹 Consolidated Filtering and Memoization
  const {
    filteredPermanentFiles,
    filteredPermanentMapConfigs,
    hasTemporaryItems,
    tempMapConfigs
  } = useMemo(() => {
    const query = permanentSearchQuery.toLowerCase().trim();
    
    // 1. Split files into permanent and temp
    const permanentFiles = allFiles.filter(f => !f.is_temp);
    const hasTempFiles = allFiles.some(f => f.is_temp);

    // 2. Split map configs into permanent and temp
    const permanentMaps = allMapConfigs.filter(m => m.is_permanent);
    const temporaryMaps = allMapConfigs.filter(m => !m.is_permanent);

    // 3. Apply search filter to permanent items
    // 🚀 Pass dynamic formats to filter logic
    const primaryOnly = filterToPrimaryFiles(permanentFiles, supportedFormats);
    const filteredFiles = query 
      ? primaryOnly.filter(f => f.name.toLowerCase().includes(query) || getBasename(f.name).toLowerCase().includes(query))
      : primaryOnly;

    const filteredMaps = query
      ? permanentMaps.filter(m => m.name.toLowerCase().includes(query) || m.dataset.toLowerCase().includes(query))
      : permanentMaps;

    return {
      filteredPermanentFiles: filteredFiles,
      filteredPermanentMapConfigs: filteredMaps,
      hasTemporaryItems: hasTempFiles || temporaryMaps.length > 0,
      tempMapConfigs: temporaryMaps
    };
  }, [allFiles, allMapConfigs, permanentSearchQuery, supportedFormats]);

  // 🔸 Open delete confirmation modal
  const openDeleteModal = (file: SessionFile) => {
    setFileToDelete(file);
    setDeleteModalOpen(true);
  };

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
        const assetMatch = key[2] === fileToDelete.asset_id;
        return (
          sessionMatch &&
          assetMatch &&
          ["cog-info", "cog-statistics", "raster", "vector"].includes(rootKey)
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

  const openRenameModal = (file: SessionFile) => {
    setFileToRename(file);
    setRenameValue(getStem(file.name) || file.name);
    setRenameModalOpen(true);
  };

  const cancelRename = () => {
    setRenameModalOpen(false);
    setFileToRename(null);
    setRenameValue("");
  };

  const confirmRename = async () => {
    if (!fileToRename) return;
    await handleRename(fileToRename, renameValue);
    cancelRename();
  };

  const openDownloadModal = (file: SessionFile) => {
    setFileToDownload(file);
    setDownloadModalOpen(true);
  };

  const cancelDownload = () => {
    setDownloadModalOpen(false);
    setFileToDownload(null);
  };

  const confirmDownload = () => {
    if (!fileToDownload || !sessionId) return;
    triggerDownload(fileToDownload.asset_id, sessionId);
    cancelDownload();
  };

  const handleViewTable = (file: SessionFile) => {
    setSelectedTableFile(file);
    setIsTableModalOpen(true);
  };

  const closeTableModal = () => {
    setSelectedTableFile(null);
    setIsTableModalOpen(false);
  };

  const handleViewMetadata = (file: SessionFile) => {
    setSelectedMetadataFile(file);
    setIsMetadataModalOpen(true);
  };

  const closeMetadataModal = () => {
    setSelectedMetadataFile(null);
    setIsMetadataModalOpen(false);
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

  return (
    <>
      <div className="w-80 h-full bg-white shadow-sm flex flex-col font-sans">
        {/* Header */}
        <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
          <div className="flex items-center gap-2">
            <FiFolder className="text-gray-600" size={18} />
            <h2 className="font-semibold text-gray-800 text-base">Data Catalog</h2>
          </div>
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
                onViewMetadata={handleViewMetadata}
                onDownload={openDownloadModal}
                onRename={openRenameModal}
                onDelete={openDeleteModal}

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
                onViewMetadata={handleViewMetadata}
                onMakePermanent={handleMakePermanent}
                onDownload={openDownloadModal}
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
        <MetadataModal
          file={selectedMetadataFile}
          isOpen={isMetadataModalOpen}
          onClose={closeMetadataModal}
        />
      </div>
      {/* 🧱 Rename Asset Modal */}
      <Modal
        isOpen={renameModalOpen}
        onClose={cancelRename}
        scrollBehavior="inside"
        size="md"
      >
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Rename Asset</h3>
          </ModalHeader>
          <ModalBody>
            <Input
              autoFocus
              value={renameValue}
              size="lg"
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Enter new asset name"
            />
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button variant="flat" onPress={cancelRename}>
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={confirmRename}
              isDisabled={!renameValue.trim()}
            >
              Save
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {/* 🧱 Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={deleteModalOpen}
        onClose={cancelDelete}
        onConfirm={confirmDelete}
        itemName={fileToDelete?.name}
      />
      {/* 🧱 Export Modal */}
      <Modal
        isOpen={downloadModalOpen}
        onClose={cancelDownload}
        scrollBehavior="inside"
        size="lg"
      >
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Export File</h3>
          </ModalHeader>
          <ModalBody className="space-y-4">
            {fileToDownload?.kind === "raster" ? (
              <p className="text-sm text-slate-600 leading-relaxed">
                This raster file will be downloaded in Cloud Optimized GeoTIFF (.tif) format.
                This format is optimized for web-based geospatial analysis. Custom format exports
                (e.g., GeoTIFF, NetCDF, PNG, JPEG, etc.) are currently under development and will be
                available in the next release as a separate export utility.
              </p>
            ) : (
              <p className="text-sm text-slate-600 leading-relaxed">
                This vector dataset will be downloaded in GeoParquet (.parquet) format. This ensures
                high-performance data storage and metadata preservation. Custom format exports
                (e.g., Shapefile, GeoJSON, KML, etc.) are currently under development and will be
                available in the next release as a separate export utility.
              </p>
            )}
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button variant="flat" onPress={cancelDownload}>
              Cancel
            </Button>
            <Button color="primary" onPress={confirmDownload}>
              OK
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};

export default FilePanel;
