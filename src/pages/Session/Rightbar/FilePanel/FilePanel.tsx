import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Tooltip
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useModalState } from "../../../../hooks/useModalState";
import { queryKeys } from "../../../../utils/queryKeys";
import { FiSearch, FiX, FiFolder, FiGrid, FiLayers, FiTable, FiDatabase, FiMap } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { ConfirmationModal } from "../../../../components/ConfirmationModal";
import { useAuth } from "../../../../hooks/useAuth";
import { selectActiveTableAssetId, selectSelectedLayers } from "../../../../redux/slices/mapSlice";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import type { MapConfig } from "../../../../types/map.types";
import type { SessionFile } from "../../../../types/session.types";
import { classifyFile, filterToPrimaryFiles, getBasename } from "../../../../utils/files";
import { useSupportedFormats } from "../../../../hooks/useSupportedFormats";
import { LayerType } from "../../../../constants/layerTypes";
import { FileSection } from "./FileSection";
import { useFileDownload } from "./hooks/useFileDownload";
import { useFileOperations } from "./hooks/useFileOperations";
import MetadataPanel from "./MetadataModal";
import { AssignCrsModal } from "./AssignCrsModal";
import { FilePanelProvider } from "./FilePanelContext";

import { openTable } from "../../../../redux/slices/mapSlice";

const FilePanel = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const activeTableAssetId = useSelector(selectActiveTableAssetId);

  const dispatch = useDispatch();
  const { isAuthenticated } = useAuth();
  
  const { data: supportedFormats = {} } = useSupportedFormats();

  const [selectedMetadataFile, setSelectedMetadataFile] =
    useState<SessionFile | null>(null);
  const [isMetadataPanelOpen, setIsMetadataPanelOpen] = useState(false);

  const deleteModal = useModalState<SessionFile>();
  const renameModal = useModalState<SessionFile | MapConfig>();
  const downloadModal = useModalState<SessionFile>();
  const assignCrsModal = useModalState<SessionFile>();
  const [renameValue, setRenameValue] = useState("");

  // 🔹 Filter state
  const [activeFilter, setActiveFilter] = useState<string>("all");

  // 🔹 Search state
  const [searchQuery, setSearchQuery] = useState("");
  const queryClient = useQueryClient();

  const { triggerDownload } = useFileDownload();

  const { handleDelete: deleteFile, handleRename, handleRenameMap, handleAssignCrs } = useFileOperations(
    sessionId,
    selectedLayers,
    activeTableAssetId
  );

  const {
    data: allFiles = [],
    isLoading,
    isFetching,
  } = useQuery<SessionFile[]>({
    queryKey: queryKeys.catalogFiles(sessionId!),
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId, include_action_required: true, include_processing: true },
      });
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
    // Auto-refresh while any file is still being processed
    refetchInterval: (query) => {
      const files: SessionFile[] = query.state.data ?? [];
      const processingStatuses = new Set(["processing", "pending_ingest", "scouting"]);
      const hasProcessing = files.some(f => processingStatuses.has(f.status ?? ""));
      return hasProcessing ? 4000 : false;
    },
  });

  const {
    data: allMapConfigs = [],
    isLoading: isLoadingMaps,
    isFetching: isFetchingMaps,
  } = useQuery<MapConfig[]>({
    queryKey: queryKeys.thematicMaps(sessionId!),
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
    filteredFiles,
    filteredMapConfigs
  } = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    
    // 1. Kind filtering — only action_required, ready, and processing assets are visible.
    let kindFiles = allFiles;
    let kindMaps = allMapConfigs;
    
    const FILTER_MAP: Record<string, (c: any) => boolean> = {
      vector: (c) => c.isVector,
      raster: (c) => c.isRaster,
      tabular: (c) => c.isTable && !c.isVector && !c.isRaster,
    };

    if (activeFilter === "thematic") {
      kindFiles = [];
      kindMaps = allMapConfigs;
    } else if (activeFilter !== "all" && FILTER_MAP[activeFilter]) {
      kindFiles = allFiles.filter(f => {
        const c = classifyFile(f.name, {
          kind: f.kind,
          file_format: f.file_format,
          supportedFormats
        });
        return FILTER_MAP[activeFilter](c);
      });
      kindMaps = [];
    } else if (activeFilter !== "all") {
      kindFiles = allFiles.filter(f => f.kind === activeFilter);
      kindMaps = [];
    }

    // 2. Search filtering
    // 🚀 Pass dynamic formats to filter logic
    const primaryOnly = filterToPrimaryFiles(kindFiles, supportedFormats);
    
    const fFiles = query 
      ? primaryOnly.filter(f =>
          f.name.toLowerCase().includes(query) ||
          (f.display_name || "").toLowerCase().includes(query) ||
          getBasename(f.name).toLowerCase().includes(query)
        )
      : primaryOnly;

    const fMaps = query
      ? kindMaps.filter(m => m.name.toLowerCase().includes(query) || m.dataset.toLowerCase().includes(query))
      : kindMaps;

    return {
      filteredFiles: fFiles,
      filteredMapConfigs: fMaps
    };
  }, [allFiles, allMapConfigs, searchQuery, activeFilter, supportedFormats]);

  const selectedLayerKeys = useMemo(() => {
    return new Set(
      selectedLayers
        .filter(l => l.layerType !== LayerType.THEMATIC && l.assetId)
        .map(l => l.assetId as string)
    );
  }, [selectedLayers]);

  const confirmDelete = async () => {
    if (!deleteModal.item) return;
    const file = deleteModal.item;
    await deleteFile(file);
    deleteModal.close();
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as Array<string>;
        return (
          key[1] === sessionId &&
          key[2] === file.asset_id &&
          ["cog-info", "cog-statistics", "raster", "vector"].includes(key[0])
        );
      },
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
  };

  const openRenameModal = (file: SessionFile) => {
    renameModal.open(file);
    setRenameValue(file.display_name || file.name);
  };

  const openRenameMapModal = (map: MapConfig) => {
    renameModal.open(map);
    setRenameValue(map.name);
  };

  const cancelRename = () => {
    renameModal.close();
    setRenameValue("");
  };

  const confirmRename = async () => {
    if (!renameModal.item) return;
    
    // Check if it's a MapConfig (has 'maplibre' property) or a SessionFile
    if ("maplibre" in renameModal.item) {
      await handleRenameMap(renameModal.item as MapConfig, renameValue);
    } else {
      await handleRename(renameModal.item as SessionFile, renameValue);
    }
    
    cancelRename();
  };

  const confirmAssignCrs = async (file: SessionFile, crs: string) => {
    try {
      await handleAssignCrs(file, crs);
      assignCrsModal.close();
    } catch {
      // error already toasted — keep modal open so user can retry
    }
  };

  const confirmDownload = () => {
    if (!downloadModal.item || !sessionId) return;
    triggerDownload(downloadModal.item.asset_id, sessionId);
    downloadModal.close();
  };

  const handleViewTable = (file: SessionFile) => {
    dispatch(openTable(file));
  };

  const handleViewTableForMap = (map: MapConfig) => {
    const sourceFile = allFiles.find((file) => file.asset_id === map.asset_id);
    if (!sourceFile) return;
    dispatch(openTable(sourceFile));
  };

  const handleViewMetadata = (file: SessionFile) => {
    setSelectedMetadataFile(file);
    setIsMetadataPanelOpen(true);
  };

  const closeMetadataPanel = () => {
    setIsMetadataPanelOpen(false);
  };

  const contextValue = useMemo(() => ({
    onViewTable: handleViewTable,
    onViewTableForMap: handleViewTableForMap,
    onViewMetadata: handleViewMetadata,
    onDownload: downloadModal.open,
    onRename: openRenameModal,
    onRenameMap: openRenameMapModal,
    onDelete: deleteModal.open,
    onAssignCrs: assignCrsModal.open
  }), [
    handleViewTable,
    handleViewTableForMap,
    handleViewMetadata,
    downloadModal.open,
    openRenameModal,
    openRenameMapModal,
    deleteModal.open,
    assignCrsModal.open
  ]);

  const filterOptions = [
    { id: "all", label: "All Types", icon: FiDatabase },
    { id: "thematic", label: "Thematic Maps", icon: FiMap },
    { id: "vector", label: "Vector Layers", icon: FiLayers },
    { id: "raster", label: "Raster Imagery", icon: FiGrid },
    { id: "tabular", label: "Tabular Data", icon: FiTable },
  ];
  return (
    <>
      <div className="w-80 h-full bg-white shadow-sm flex flex-col font-sans relative overflow-hidden">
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

        {/* Search Bar */}
        <div className="px-5 py-3">
          <Input
            size="sm"
            placeholder="Search files..."
            value={searchQuery}
            onValueChange={setSearchQuery}
            startContent={<FiSearch className="text-gray-400 ml-1" size={16} />}
            classNames={{
              input: "text-sm text-gray-700",
              inputWrapper: "h-9 bg-gray-50 border-1 border-gray-100 hover:bg-gray-100 focus-within:bg-white rounded-xl shadow-sm transition-all",
              innerWrapper: "gap-3",
            }}
          />
        </div>

        {/* Compact Type Filters */}
        <div className="px-5 pb-3 flex items-center justify-between">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-tight">Type</span>
          <div className="flex bg-gray-100 p-0.5 rounded-lg border border-gray-200">
            {filterOptions.map((opt) => {
              const Icon = opt.icon;
              const isActive = activeFilter === opt.id;
              return (
                <Tooltip key={opt.id} content={opt.label} placement="bottom" size="sm" delay={500}>
                  <button
                    onClick={() => setActiveFilter(opt.id)}
                    className={`
                      p-1.5 rounded-md transition-all cursor-pointer
                      ${isActive 
                        ? "bg-white text-[#2C798C] shadow-sm ring-1 ring-black/5" 
                        : "text-gray-400 hover:text-gray-600"
                      }
                    `}
                  >
                    <Icon size={14} />
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4 border-t border-gray-50 pt-2">
          <FilePanelProvider value={contextValue}>
            <FileSection
              title=""
              files={filteredFiles}
              mapConfigs={filteredMapConfigs}
              isLoading={
                isLoading || isFetching || isLoadingMaps || isFetchingMaps
              }
              searchQuery={searchQuery}
              supportedFormats={supportedFormats}
              selectedLayerKeys={selectedLayerKeys}
            />
          </FilePanelProvider>
        </div>

        <MetadataPanel
          file={selectedMetadataFile}
          isOpen={isMetadataPanelOpen}
          onClose={closeMetadataPanel}
        />
      </div>
      {/* 🧱 Rename Asset Modal */}
      <Modal
        isOpen={renameModal.isOpen}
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
        isOpen={deleteModal.isOpen}
        onClose={deleteModal.close}
        onConfirm={confirmDelete}
        itemName={deleteModal.item?.name}
      />
      {/* 🧱 Download Modal */}
      <Modal
        isOpen={downloadModal.isOpen}
        onClose={downloadModal.close}
        scrollBehavior="inside"
        size="lg"
      >
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Download File</h3>
          </ModalHeader>
          <ModalBody className="space-y-4">
            {downloadModal.item?.kind === "raster" ? (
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
            <Button variant="flat" onPress={downloadModal.close}>
              Cancel
            </Button>
            <Button color="primary" onPress={confirmDownload}>
              OK
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <AssignCrsModal
        file={assignCrsModal.item}
        isOpen={assignCrsModal.isOpen}
        onClose={assignCrsModal.close}
        onConfirm={confirmAssignCrs}
      />
    </>
  );
};

export default FilePanel;
