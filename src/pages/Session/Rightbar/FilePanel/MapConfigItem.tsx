import { ConfirmationModal } from "@/components/ConfirmationModal";
import {
  addToast,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Spinner,
} from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/utils/queryKeys";
import React, { useState } from "react";
import {
  FaCrosshairs,
  FaEllipsisH,
  FaEye,
  FaEyeSlash,
  FaMap,
  FaPen,
  FaTable,
  FaTrash,
} from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import {
  addLayer,
  clearThematicLoading,
  removeLayer,
  selectSelectedLayers,
  selectThematicIsLoading,
  setIsExpanded,
} from "../../../../redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import type { MapConfig } from "../../../../types/map.types";
import { LayerType } from "@/constants/layerTypes";
import { useFilePanelContext } from "./FilePanelContext";

const buildJoinDataQueryKey = (mapConfig: MapConfig) => [
  "join-data",
  mapConfig.asset_id,
  mapConfig.column,
  (mapConfig.map_type || mapConfig.legend?.type || "binned").toLowerCase(),
  (mapConfig.normalize_mode || mapConfig.legend?.normalize_mode || "none").toLowerCase(),
  mapConfig.normalize_by || mapConfig.legend?.normalize_by || null,
] as const;

interface MapConfigItemProps {
  mapConfig: MapConfig;
}

export const MapConfigItem: React.FC<MapConfigItemProps> = ({ mapConfig }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const dispatch = useDispatch();
  const { zoomToLayer } = useZoomToLayer();
  const { onRenameMap, onViewTableForMap } = useFilePanelContext();
  const queryClient = useQueryClient();
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Check if this map is selected
  const isSelected = selectedLayers.some(
    (l) => l.layerType === LayerType.THEMATIC && l.mapConfig?.id === mapConfig.id
  );

  const mapId = String(mapConfig.id);
  const isLoading = useSelector(selectThematicIsLoading(mapId));

  const handleToggle = async () => {
    const mapLayer = {
      name: mapConfig.name,
      layerType: LayerType.THEMATIC as const,
      mapConfig: mapConfig,
    };

    if (isSelected) {
      if (sessionId) {
        queryClient.cancelQueries({
          queryKey: buildJoinDataQueryKey(mapConfig),
        });
      }
      dispatch(clearThematicLoading(mapId));
      dispatch(removeLayer(mapLayer));
    } else {
      const queryKey = ["thematic-tile", sessionId, mapConfig.id];
      const queryState = queryClient.getQueryState(queryKey);
      if (queryState?.status === "error") {
        await queryClient.invalidateQueries({ queryKey });
      }
      dispatch(addLayer(mapLayer));
      dispatch(setIsExpanded(true));
    }
  };

  const handleZoomToLayer = () => {
    zoomToLayer({ layerType: LayerType.THEMATIC, mapConfig });
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/visualizations/maps/config/${mapConfig.id}`, {
        params: { session_id: sessionId },
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.thematicMaps(sessionId!),
      });
      setDeleteModalOpen(false);

      if (isSelected) {
        dispatch(
          removeLayer({
            name: mapConfig.name,
            layerType: LayerType.THEMATIC,
            mapConfig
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
      <li className="bg-orange-50/40 p-1.5 rounded-md relative border-l-2 border-orange-400 transition-all hover:bg-orange-50/60">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-1.5 min-w-0 flex-1">
            <div className="w-1" />

            <button
              onClick={(e) => {
                e.stopPropagation();
                handleToggle();
              }}
              className="flex-shrink-0 cursor-pointer text-gray-500 hover:text-blue-600"
              title={isSelected ? "Hide layer" : "Show layer"}
            >
              {isSelected ? (
                <FaEye size={13} />
              ) : (
                <FaEyeSlash size={13} />
              )}
            </button>

            <div className="flex-shrink-0 ml-0.5 text-orange-600">
              <FaMap size={13} />
            </div>

            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className="text-xs font-medium text-gray-800 truncate"
                  title={mapConfig.name}
                >
                  {mapConfig.name}
                </span>
                {isLoading && <Spinner size="sm" className="shrink-0" />}
              </div>
              <div className="flex items-center text-[10px] text-gray-500 gap-1">
                <span className="truncate">
                  {isLoading ? "Setting up..." : "Thematic Map"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Dropdown>
              <DropdownTrigger>
                <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800 outline-none">
                  <FaEllipsisH size={13} />
                </button>
              </DropdownTrigger>
              <DropdownMenu aria-label="Map actions">
                <DropdownItem
                  key={`${mapConfig.id}-view-table`}
                  startContent={<FaTable size={13} />}
                  onPress={() => onViewTableForMap(mapConfig)}
                >
                  View Table
                </DropdownItem>

                <DropdownItem
                  key={`${mapConfig.id}-zoom-layer`}
                  startContent={<FaCrosshairs size={13} />}
                  onPress={handleZoomToLayer}
                >
                  Zoom to Layer
                </DropdownItem>

                <DropdownItem
                  key="rename"
                  startContent={<FaPen size={13} />}
                  onPress={() => onRenameMap(mapConfig)}
                >
                  Rename
                </DropdownItem>

                <DropdownItem
                  key="delete"
                  className="text-danger"
                  startContent={<FaTrash size={13} />}
                  onPress={() => setDeleteModalOpen(true)}
                >
                  Delete
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>
          </div>
        </div>
      </li>

      <ConfirmationModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleDelete}
        title="Confirm Deletion"
        message="Are you sure you want to delete"
        itemName={mapConfig.name}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        confirmColor="danger"
      />
    </>
  );
};
