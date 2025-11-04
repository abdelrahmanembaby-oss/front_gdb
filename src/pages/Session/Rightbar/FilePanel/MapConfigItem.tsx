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
} from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { FaEllipsisH, FaEye, FaEyeSlash, FaTrash } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import {
  addLayer,
  removeLayer,
  selectSelectedLayers,
  setIsExpanded,
} from "../../../../redux/slices/mapSlice";
import type { MapConfig } from "../../../../types/map.types";
import { FILE_TYPE_ICONS } from "../../../../utils/data";

interface MapConfigItemProps {
  mapConfig: MapConfig;
}

export const MapConfigItem: React.FC<MapConfigItemProps> = ({ mapConfig }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Check if this map is selected
  const isSelected = selectedLayers.some(
    (l) => l.layerType === "thematic" && l.mapConfig?.id === mapConfig.id
  );

  const handleToggle = () => {
    const parsedGeojson =
      typeof mapConfig.geojson === "string"
        ? JSON.parse(mapConfig.geojson)
        : mapConfig.geojson;

    const mapLayer = {
      name: mapConfig.dataset,
      layerType: "thematic" as const,
      mapConfig: { ...mapConfig, geojson: parsedGeojson },
    };

    if (isSelected) {
      dispatch(removeLayer(mapLayer));
    } else {
      dispatch(addLayer(mapLayer));
      dispatch(setIsExpanded(true));
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/visualizations/maps/config/${mapConfig.id}`, {
        params: { session_id: sessionId },
      });
      await queryClient.invalidateQueries({
        queryKey: ["thematicMaps", sessionId],
      });
      setDeleteModalOpen(false);

      // Remove from selected layers if selected
      if (isSelected) {
        const parsedGeojson =
          typeof mapConfig.geojson === "string"
            ? JSON.parse(mapConfig.geojson)
            : mapConfig.geojson;
        dispatch(
          removeLayer({
            name: mapConfig.dataset,
            layerType: "thematic",
            mapConfig: { ...mapConfig, geojson: parsedGeojson },
          })
        );
      }

      addToast({ title: "Map Deleted", color: "success" });
    } catch (err) {
      console.error("Failed to delete map config:", err);
      addToast({
        title: "Failed to delete map. Please try again.",
        color: "danger",
      });
    }
  };

  return (
    <>
      <li className="bg-gray-50 p-2 rounded-md border border-gray-200">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <button
              onClick={handleToggle}
              className="cursor-pointer text-gray-500 hover:text-blue-600"
              title={isSelected ? "Hide layer" : "Show layer"}
            >
              {isSelected ? <FaEye size={13} /> : <FaEyeSlash size={13} />}
            </button>

            {(() => {
              const IconComponent = FILE_TYPE_ICONS.THEMATIC.icon;
              const config = FILE_TYPE_ICONS.THEMATIC;
              return <IconComponent size={config.size} className={config.className} title={config.title} />;
            })()}

            <div>
              <p className="font-medium text-xs text-gray-800">
                {mapConfig.name}
              </p>
              <p className="text-xs text-gray-500">Dataset: {mapConfig.dataset}</p>
            </div>
          </div>

          <Dropdown>
            <DropdownTrigger>
              <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
                <FaEllipsisH size={13} />
              </button>
            </DropdownTrigger>
            <DropdownMenu aria-label="Map actions">
              <DropdownItem
                key={`${mapConfig.id}-delete`}
                className="text-danger"
                startContent={<FaTrash />}
                onClick={() => setDeleteModalOpen(true)}
              >
                Delete
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
        </div>
      </li>

      {/* Delete confirmation modal */}
      <Modal size="md" isOpen={deleteModalOpen} onClose={() => setDeleteModalOpen(false)}>
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Confirm Deletion</h3>
          </ModalHeader>
          <ModalBody>
            Are you sure you want to delete <strong>{mapConfig.name}</strong>?
            This action cannot be undone.
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button onPress={() => setDeleteModalOpen(false)}>Cancel</Button>
            <Button color="danger" onPress={handleDelete}>
              Delete
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};

