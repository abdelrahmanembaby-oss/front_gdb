import {
    addToast,
    Button,
    Dropdown,
    DropdownItem,
    DropdownMenu,
    DropdownTrigger,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    Skeleton,
 } from "@heroui/react";
 import { useQuery, useQueryClient } from "@tanstack/react-query";
 import { useState, useMemo, useCallback } from "react";
import {
    FaCrosshairs,
    FaDownload,
    FaEllipsisH,
    FaEye,
    FaEyeSlash,
    FaMap,
    FaTable,
    FaTrash,
 } from "react-icons/fa";
 import { useDispatch, useSelector } from "react-redux";
 import { useParams } from "react-router-dom";
 import api from "../../../../../axios/Axios";
 import { useAuth } from "../../../../../hooks/useAuth";
 import { useZoomToLayer } from "../../../../../hooks/useZoomToLayer";
 import { useTileServerPrecheck } from "../../../../../hooks/useTileServerPrecheck";
 import {
    addLayer,
    removeLayer,
    selectSelectedLayers,
    selectLayerProgress,
    setIsExpanded,
 } from "../../../../../redux/slices/mapSlice";
 import type { MapConfig } from "../../../../../types/map.types";
 import type { SessionFile } from "../../../../../types/session.types";
 import {
    FILE_TYPE_ICONS,
    MAP_FILE_EXTS,
    RASTER_FILE_EXTS,
    TABLE_FILE_EXTS,
    VECTOR_FILE_EXTS,
 } from "../../../../../utils/data";
 import { filterToPrimaryFiles, getBasename } from "../../../../../utils/files";

 interface TemporaryFilesProps {
    searchQuery?: string;
    onViewTable: (file: SessionFile) => void;
    onMakePermanent: (file: SessionFile) => Promise<void>;
    onDownload: (file: SessionFile) => void;
    onDelete: (file: SessionFile) => void;
    onMakeMapPermanent?: (mapConfig: MapConfig) => Promise<void>;
    tempMapConfigs?: MapConfig[];
 }

 type UnifiedItem =
    | { type: "file"; data: SessionFile }
    | { type: "map"; data: MapConfig };

 const TemporayFiles: React.FC<TemporaryFilesProps> = ({
    searchQuery = "",
    onViewTable,
    onMakePermanent,
    onDownload,
    onDelete,
    onMakeMapPermanent,
    tempMapConfigs = [],
 }) => {
    const { id: sessionId } = useParams<{ id: string }>();
    const [mapDeleteModalOpen, setMapDeleteModalOpen] = useState(false);
    const [mapToDelete, setMapToDelete] = useState<MapConfig | null>(null);
    const queryClient = useQueryClient();
    const { isAuthenticated } = useAuth();
    const dispatch = useDispatch();
    const { zoomToLayer } = useZoomToLayer();
    const checkTileServer = useTileServerPrecheck();

    const selectedLayers = useSelector(selectSelectedLayers);
    const layerProgress = useSelector(selectLayerProgress);

    // Helper function to get file type icon
    const getFileTypeIcon = (filename: string) => {
        const isRasterFile = RASTER_FILE_EXTS.some((ext) =>
            filename.toLowerCase().endsWith(ext)
        );
        const isVectorFile = VECTOR_FILE_EXTS.some((ext) =>
            filename.toLowerCase().endsWith(ext)
        );

        let fileType: keyof typeof FILE_TYPE_ICONS = "DEFAULT";
        if (isRasterFile) {
            fileType = "RASTER";
        } else if (isVectorFile) {
            fileType = "VECTOR";
        }
        const IconComponent = FILE_TYPE_ICONS[fileType].icon;
        const config = FILE_TYPE_ICONS[fileType];
        return <IconComponent size={config.size} className={config.className} title={config.title} />;
    };

    // Get type text for display (keeping from new version)
    const getTypeText = (filename: string) => {
        const isRaster = RASTER_FILE_EXTS.some((ext) => filename.toLowerCase().endsWith(ext));
        const isVector = VECTOR_FILE_EXTS.some((ext) => filename.toLowerCase().endsWith(ext));
        const isTable = TABLE_FILE_EXTS.some((ext) => filename.toLowerCase().endsWith(ext));
        if (isRaster) return "Raster";
        if (isVector) return "Vector";
        if (isTable) return "Table";
        return "File";
    };

    const { data: allFiles = [], isLoading: loadingTempFiles } = useQuery({
        queryKey: ["allFiles", sessionId],
        queryFn: async () => {
            if (!sessionId) return [];
            const { data } = await api.get("/files", {
                params: { session_id: sessionId },
            });
            return data?.files || [];
        },
        enabled: isAuthenticated && !!sessionId,
    });

    const tempFiles = allFiles.filter((file: SessionFile) => file.is_temp === true);

    // Combine files and maps into a unified list and filter based on search query
    const unifiedItems: UnifiedItem[] = useMemo(() => {
        const allItems: UnifiedItem[] = [
            ...filterToPrimaryFiles(tempFiles).map((file) => ({
                type: "file" as const,
                data: file,
            })),
            ...tempMapConfigs.map((map) => ({ type: "map" as const, data: map })),
        ];

        if (!searchQuery.trim()) {
            return allItems;
        }

        const query = searchQuery.toLowerCase();
        return allItems.filter((item) => {
            if (item.type === "file") {
                const file = item.data as SessionFile;
                const fileName = file.name.toLowerCase();
                const baseName = getBasename(file.name).toLowerCase();
                return fileName.includes(query) || baseName.includes(query);
            } else {
                // Map config
                const map = item.data as MapConfig;
                const mapName = map.name.toLowerCase();
                const datasetName = map.dataset.toLowerCase();
                return mapName.includes(query) || datasetName.includes(query);
            }
        });
    }, [tempFiles, tempMapConfigs, searchQuery]);

    const isLoading = loadingTempFiles;

    const cancelRasterTask = useCallback(
        async (filename: string) => {
            const taskId = layerProgress[filename]?.taskId;
            if (!taskId || !sessionId) return;
            try {
                await api.post(`/tasks/${taskId}/stop`, {}, { params: { session_id: sessionId } });
                addToast({
                    title: `Cancelled ${getBasename(filename)}`,
                    color: "default",
                });
            } catch (err) {
                addToast({
                    title: `Failed to cancel ${getBasename(filename)}`,
                    color: "danger",
                });
            }
        },
        [layerProgress, sessionId]
    );

    const handleToggleFile = async (file: SessionFile) => {
        const isRaster = RASTER_FILE_EXTS.some((ext) =>
            file.name.toLowerCase().endsWith(ext)
        );
        const layerType = isRaster ? "raster" : "vector";
        const isCurrentlySelected = selectedLayers.some(
            (f) => f.name === file.name && f.layerType === layerType
        );

        if (isCurrentlySelected) {
            if (layerType === "raster" && layerProgress[file.name]?.isProcessing) {
                await cancelRasterTask(file.name);
            }
            dispatch(removeLayer({ name: file.name, layerType }));
        } else {
            const ok = await checkTileServer();
            if (!ok) return;
            if (layerType === "raster") {
                const queryKey = ["raster", file.name, sessionId];
                const queryState = queryClient.getQueryState(queryKey);
                if (queryState?.status === "error") {
                    await queryClient.invalidateQueries({ queryKey });
                }
            } else {
                const queryKey = ["vector", file.name, sessionId];
                const queryState = queryClient.getQueryState(queryKey);
                if (queryState?.status === "error") {
                    await queryClient.invalidateQueries({ queryKey });
                }
            }
            dispatch(addLayer({ name: file.name, layerType }));
            dispatch(setIsExpanded(true));
        }
    };

    const handleToggleMap = async (cfg: MapConfig) => {

        const mapLayer = {
            name: cfg.dataset,
            layerType: "thematic" as const,
            mapConfig: cfg,
        };

        // For thematic layers, check by mapConfig.id
        const isSelected = selectedLayers.some(
            (l) => l.layerType === "thematic" && l.mapConfig?.id === cfg.id
        );

        if (isSelected) {
            dispatch(removeLayer(mapLayer));
        } else {
            const ok = await checkTileServer();
            if (!ok) return;
            const queryKey = ["thematic-tile", sessionId, cfg.dataset];
            const queryState = queryClient.getQueryState(queryKey);
            if (queryState?.status === "error") {
                await queryClient.invalidateQueries({ queryKey });
            }
            dispatch(addLayer(mapLayer));
            dispatch(setIsExpanded(true));
        }
    };

    const handleZoomFile = (file: SessionFile) => {
        const isRaster = RASTER_FILE_EXTS.some((ext) =>
            file.name.toLowerCase().endsWith(ext)
        );
        zoomToLayer({
            layerType: isRaster ? "raster" : "vector",
            name: file.name,
        });
    };

    const handleZoomMap = (cfg: MapConfig) => {
        zoomToLayer({ layerType: "thematic", mapConfig: cfg });
    };

    const openMapDeleteModal = (cfg: MapConfig) => {
        setMapToDelete(cfg);
        setMapDeleteModalOpen(true);
    };

    const confirmMapDelete = async () => {
        if (!mapToDelete || !sessionId) return;
        try {
            await api.delete(`/visualizations/maps/config/${mapToDelete.id}`, {
                params: { session_id: sessionId },
            });
            await queryClient.invalidateQueries({
                queryKey: ["thematicMaps", sessionId],
            });
            setMapDeleteModalOpen(false);

            dispatch(
                removeLayer({
                    name: mapToDelete.dataset,
                    layerType: "thematic",
                    mapConfig: mapToDelete,
                })
            );
            setMapToDelete(null);
            addToast({ title: "Map Deleted", color: "success" });
        } catch (err) {
            console.error("Failed to delete map config:", err);
            addToast({
                title: "Failed to delete map. Please try again.",
                color: "danger",
            });
        }
    };

    const cancelMapDelete = () => {
        setMapDeleteModalOpen(false);
        setMapToDelete(null);
    };

    return (
        <>
            <div>
                {isLoading ? (
                    <ul className="space-y-1.5">
                        {[1, 2, 3].map((i) => (
                            <li
                                key={i}
                                className="bg-gray-50 p-1.5 rounded-md"
                            >
                                <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
                            </li>
                        ))}
                    </ul>
                ) : unifiedItems.length === 0 ? (
                    <p className="text-gray-400 text-sm">
                        {searchQuery.trim() ? "No results found." : "No temporary files or maps."}
                    </p>
                ) : (
                    <ul className="space-y-1.5">
                        {unifiedItems.map((item, idx) => {
                            if (item.type === "file") {
                                const file = item.data;
                                const ext = "." + (file.name.split(".").pop() || "");
                                const isTableFile = TABLE_FILE_EXTS.includes(ext);
                                const isMapFile = MAP_FILE_EXTS.includes(ext);
                                const isRaster = RASTER_FILE_EXTS.some((ext) =>
                                    file.name.toLowerCase().endsWith(ext)
                                );
                                const layerType = isRaster ? "raster" : "vector";
                                const isSelected = selectedLayers.some(
                                    (f) => f.name === file.name && f.layerType === layerType
                                );

                                return (
                                    <li
                                        key={`file-${file.name}`}
                                        className={`bg-gray-50 p-1.5 rounded-md ${isSelected
                                            ? "bg-blue-50"
                                            : "hover:bg-gray-100"
                                            }`}
                                    >
                                        <div className="flex justify-between items-center">
                                            <div className="flex items-center space-x-1.5 min-w-0">
                                                {isMapFile && (
                                                    <button
                                                        onClick={() => handleToggleFile(file)}
                                                        className="cursor-pointer text-gray-500 hover:text-blue-600 flex-shrink-0"
                                                        title={isSelected ? "Hide layer" : "Show layer"}
                                                    >
                                                        {isSelected ? (
                                                            <FaEye size={13} />
                                                        ) : (
                                                            <FaEyeSlash size={13} />
                                                        )}
                                                    </button>
                                                )}
                                                <div className="flex-shrink-0">{getFileTypeIcon(file.name)}</div>
                                                <div className="flex flex-col min-w-0">
                                                    <span className="text-xs font-semibold text-gray-800 truncate">
                                                        {getBasename(file.name)}
                                                    </span>
                                                    <div className="flex items-center text-[10px] text-gray-500 gap-1">
                                                        <span>{file.size}</span>
                                                        <span className="w-0.5 h-0.5 rounded-full bg-gray-400" />
                                                        <span>{getTypeText(file.name)}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <Dropdown>
                                                <DropdownTrigger>
                                                    <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
                                                        <FaEllipsisH size={13} />
                                                    </button>
                                                </DropdownTrigger>
                                                <DropdownMenu aria-label="File actions">
                                                    {isTableFile && (
                                                        <DropdownItem
                                                            key={`${file.name}-view-table`}
                                                            startContent={<FaTable />}
                                                            onClick={() => onViewTable(file)}
                                                        >
                                                            View Table
                                                        </DropdownItem>
                                                    )}

                                                    {isMapFile && (
                                                        <DropdownItem
                                                            key={`${file.name}-zoom-layer`}
                                                            startContent={<FaCrosshairs />}
                                                            onClick={() => handleZoomFile(file)}
                                                        >
                                                            Zoom to Layer
                                                        </DropdownItem>
                                                    )}

                                                    <DropdownItem
                                                        startContent={<FaMap />}
                                                        key={`${file.name}-make-permanent`}
                                                        onClick={() => onMakePermanent(file)}
                                                    >
                                                        Make Permanent
                                                    </DropdownItem>

                                                    <DropdownItem
                                                        key={`${file.name}-download`}
                                                        startContent={<FaDownload />}
                                                        onClick={() => onDownload(file)}
                                                    >
                                                        Download
                                                    </DropdownItem>

                                                    <DropdownItem
                                                        key={`${file.name}-delete`}
                                                        className="text-danger"
                                                        startContent={<FaTrash />}
                                                        onClick={() => onDelete(file)}
                                                    >
                                                        Delete
                                                    </DropdownItem>
                                                </DropdownMenu>
                                            </Dropdown>
                                        </div>
                                    </li>
                                );
                            } else {
                                // Map config item
                                const cfg = item.data;
                                // For thematic layers, check by mapConfig.id
                                const isSelected = selectedLayers.some(
                                    (l) =>
                                        l.layerType === "thematic" && l.mapConfig?.id === cfg.id
                                );

                                return (
                                    <li
                                        key={`map-${cfg.id}`}
                                        className={`bg-gray-50 p-1.5 rounded-md ${isSelected ? "bg-blue-50" : "hover:bg-gray-100"
                                            }`}
                                    >
                                        <div className="flex justify-between items-center flex-wrap gap-1">
                                            <div className="flex items-center space-x-1.5 flex-1 min-w-0">
                                                <button
                                                    onClick={() => handleToggleMap(cfg)}
                                                    className="cursor-pointer text-gray-500 hover:text-blue-600 flex-shrink-0"
                                                    title={isSelected ? "Hide layer" : "Show layer"}
                                                >
                                                    {isSelected ? <FaEye size={13} /> : <FaEyeSlash size={13} />}
                                                </button>

                                                {(() => {
                                                    const IconComponent = FILE_TYPE_ICONS.THEMATIC.icon;
                                                    const config = FILE_TYPE_ICONS.THEMATIC;
                                                    return (
                                                        <IconComponent
                                                            size={config.size}
                                                            className={`${config.className} flex-shrink-0`}
                                                            title={config.title}
                                                        />
                                                    );
                                                })()}

                                                <div className="min-w-0">
                                                    <p className="font-medium text-xs text-gray-800 break-words whitespace-normal">
                                                        {cfg.name}
                                                    </p>
                                                    <p className="text-xs text-gray-500 break-words whitespace-normal">
                                                        Dataset: {cfg.dataset}
                                                    </p>
                                                </div>
                                            </div>

                                            <Dropdown>
                                                <DropdownTrigger>
                                                    <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800 flex-shrink-0">
                                                        <FaEllipsisH size={13} />
                                                    </button>
                                                </DropdownTrigger>
                                                <DropdownMenu aria-label="Map actions">
                                                    {onMakeMapPermanent && (
                                                        <DropdownItem
                                                            key={`${cfg.id}-make-permanent`}
                                                            startContent={<FaMap />}
                                                            onClick={() => onMakeMapPermanent(cfg)}
                                                        >
                                                            Make Permanent
                                                        </DropdownItem>
                                                    )}

                                                    <DropdownItem
                                                        key={`${cfg.id}-zoom-layer`}
                                                        startContent={<FaCrosshairs />}
                                                        onClick={() => handleZoomMap(cfg)}
                                                    >
                                                        Zoom to Layer
                                                    </DropdownItem>

                                                    <DropdownItem
                                                        key={`${cfg.id}-delete`}
                                                        className="text-danger"
                                                        startContent={<FaTrash />}
                                                        onClick={() => openMapDeleteModal(cfg)}
                                                    >
                                                        Delete
                                                    </DropdownItem>
                                                </DropdownMenu>
                                            </Dropdown>
                                        </div>
                                    </li>

                                );
                            }
                        })}
                    </ul>
                )}
            </div>

            {/* Delete confirmation modal */}
            <Modal size="md" isOpen={mapDeleteModalOpen} onClose={cancelMapDelete}>
                <ModalContent className="w-full p-3">
                    <ModalHeader>
                        <h3 className="text-md font-semibold">Confirm Deletion</h3>
                    </ModalHeader>
                    <ModalBody>
                        Are you sure you want to delete <strong>{mapToDelete?.name}</strong>
                        ? This action cannot be undone.
                    </ModalBody>
                    <ModalFooter className="justify-end gap-2">
                        <Button onPress={cancelMapDelete}>Cancel</Button>
                        <Button color="danger" onPress={confirmMapDelete}>
                            Delete
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </>
    );
 };

 export default TemporayFiles;
