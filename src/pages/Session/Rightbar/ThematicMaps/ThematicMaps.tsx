import {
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
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { FaEllipsisH, FaEye, FaEyeSlash, FaTrash } from "react-icons/fa";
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
import type { PanelType } from "../../../../types/PanelType";
import type { MapConfig } from "../../../../types/map.types";

interface FilePanelProps {
  togglePanel: (panel: PanelType) => void;
}

const ThematicMaps: React.FC<FilePanelProps> = ({ togglePanel }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const selectedLayers = useSelector(selectSelectedLayers);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [mapToDelete, setMapToDelete] = useState<MapConfig | null>(null);

  const {
    data: mapConfigs = [],
    isLoading: loadingMapConfigs,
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

  const handleToggleMap = (cfg: MapConfig) => {
    const parsedGeojson =
      typeof cfg.geojson === "string" ? JSON.parse(cfg.geojson) : cfg.geojson;

    const mapLayer = {
      name: cfg.dataset,
      layerType: "thematic" as const,
      mapConfig: { ...cfg, geojson: parsedGeojson },
    };

    const isSelected = selectedLayers.some(
      (l) => l.name === mapLayer.name && l.layerType === mapLayer.layerType
    );

    if (isSelected) {
      dispatch(removeLayer(mapLayer));
      dispatch(setTargetLayerForFit(null));
    } else {
      dispatch(addLayer(mapLayer));
      dispatch(setIsExpanded(true));
      dispatch(
        setTargetLayerForFit({
          name: mapLayer.name,
          layerType: mapLayer.layerType,
        })
      );
    }
  };

  // 🗑️ Deletion modal logic
  const openDeleteModal = (cfg: MapConfig) => {
    setMapToDelete(cfg);
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!mapToDelete || !sessionId) return;
    try {
      await api.delete(`/visualizations/maps/config/${mapToDelete.id}`, {
        params: { session_id: sessionId },
      });
      await queryClient.invalidateQueries({
        queryKey: ["thematicMaps", sessionId],
      });
      setDeleteModalOpen(false);
      setMapToDelete(null);
    } catch (err) {
      console.error("Failed to delete map config:", err);
      alert("Failed to delete map. Please try again.");
    }
  };

  const cancelDelete = () => {
    setDeleteModalOpen(false);
    setMapToDelete(null);
  };

  return (
    <>
      <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
        <div className="flex justify-between items-center p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Thematic Maps</h2>
          <button
            onClick={() => togglePanel(null)}
            className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
          >
            <FiX />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loadingMapConfigs ? (
            <p>Loading thematic maps...</p>
          ) : mapConfigs.length === 0 ? (
            <p>No thematic maps found.</p>
          ) : (
            <ul className="space-y-2">
              {mapConfigs.map((cfg) => {
                const isSelected = selectedLayers.some(
                  (l) => l.name === cfg.dataset && l.layerType === "thematic"
                );

                return (
                  <li
                    key={cfg.id}
                    className={`bg-gray-50 p-2 rounded-md border border-gray-200 flex justify-between items-center ${isSelected
                      ? "bg-blue-50 border-blue-300"
                      : "hover:bg-gray-100"
                      }`}
                  >
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleToggleMap(cfg)}
                        className="text-gray-500 hover:text-blue-600"
                        title={isSelected ? "Hide layer" : "Show layer"}
                      >
                        {isSelected ? <FaEye /> : <FaEyeSlash />}
                      </button>

                      <div>
                        <p className="font-medium text-sm text-gray-800">
                          {cfg.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          Dataset: {cfg.dataset}
                        </p>
                      </div>
                    </div>

                    {/* ⋯ Dropdown menu */}
                    <Dropdown>
                      <DropdownTrigger>
                        <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
                          <FaEllipsisH />
                        </button>
                      </DropdownTrigger>
                      <DropdownMenu aria-label="Map actions">
                        <DropdownItem
                          key={`${cfg.id}-delete`}
                          className="text-danger"
                          startContent={<FaTrash />}
                          onClick={() => openDeleteModal(cfg)}
                        >
                          Delete
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <Modal isOpen={deleteModalOpen} onClose={cancelDelete}>
        <ModalContent className="max-w-sm w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Confirm Deletion</h3>
          </ModalHeader>
          <ModalBody>
            Are you sure you want to delete{" "}
            <strong>{mapToDelete?.name}</strong>? This action cannot be undone.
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

export default ThematicMaps;
