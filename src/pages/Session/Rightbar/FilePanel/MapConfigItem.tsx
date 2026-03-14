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
import React, { useState } from "react";
import {
  FaCrosshairs,
  FaEllipsisH,
  FaEye,
  FaEyeSlash,
  FaMap,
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
import type { RootState } from "@/redux/store";

interface MapConfigItemProps {
  mapConfig: MapConfig;
}

export const MapConfigItem: React.FC<MapConfigItemProps> = ({ mapConfig }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);
  const dispatch = useDispatch();
  const { zoomToLayer } = useZoomToLayer();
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
          queryKey: ["join-data", mapConfig.asset_id, mapConfig.column, mapId],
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
        queryKey: ["thematicMaps", sessionId],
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
      <li className="group flex items-center justify-between p-2 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer border border-transparent hover:border-gray-100">
         <div className="flex items-center gap-3 min-w-0 flex-1">
             {/* Icon Box - Using Orange/Yellow for Thematic Maps to distinguish */}
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-orange-100 text-orange-600">
                <FaMap size={18} />
            </div>

             <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-gray-800 truncate" title={mapConfig.name}>
                      {mapConfig.name}
                  </span>
                  {isLoading && <Spinner size="sm" className="shrink-0" />}
                </div>
                <div className="flex items-center text-[11px] text-gray-500 gap-1.5">
                    <span className="truncate">{isLoading ? "Setting up..." : "Thematic Map"}</span>
                </div>
            </div>
         </div>

         <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
                onClick={(e) => { e.stopPropagation(); handleToggle(); }}
                className={`p-1.5 rounded-md hover:bg-gray-200 transition ${isSelected ? 'text-blue-600' : 'text-gray-400'}`}
                title={isSelected ? "Hide layer" : "Show layer"}
            >
                {isLoading ? <Spinner size="sm" /> : (isSelected ? <FaEye size={14} /> : <FaEyeSlash size={14} />)}
            </button>

            <Dropdown>
                <DropdownTrigger>
                <button className="p-1.5 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition outline-none">
                    <FaEllipsisH size={14} />
                </button>
                </DropdownTrigger>
                <DropdownMenu aria-label="Map actions">
                <DropdownItem
                    key={`${mapConfig.id}-zoom-layer`}
                    startContent={<FaCrosshairs />}
                    onClick={handleZoomToLayer}
                >
                    Zoom to Layer
                </DropdownItem>

                <DropdownItem
                    key="delete"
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
