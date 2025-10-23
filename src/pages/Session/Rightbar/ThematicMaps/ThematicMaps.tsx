import { useQuery } from "@tanstack/react-query";
import React from "react";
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
  const selectedLayers = useSelector(selectSelectedLayers);

  const { data: mapConfigs = [], isLoading: loadingMapConfigs } = useQuery<
    MapConfig[]
  >({
    queryKey: ["allMapConfigs", sessionId],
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

    // Toggle: if already selected, remove; otherwise, add
    const isSelected = selectedLayers.some((l) => l.name === mapLayer.name);

    if (isSelected) {
      dispatch(removeLayer(mapLayer));
    } else {
      dispatch(addLayer(mapLayer));
      dispatch(setIsExpanded(true));
      dispatch(setTargetLayerForFit(mapLayer.name));
    }
  };

  return (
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
          <p>Loading map configs...</p>
        ) : mapConfigs.length === 0 ? (
          <p>No map configs found.</p>
        ) : (
          <ul className="text-sm">
            {mapConfigs.map((cfg, idx) => {
              const isSelected = selectedLayers.some(
                (l) => l.name === cfg.dataset
              );
              return (
                <li
                  key={idx}
                  className={`mb-2 border p-2 rounded cursor-pointer ${isSelected
                    ? "bg-blue-50 border-blue-300"
                    : "bg-gray-50 hover:bg-gray-100"
                    }`}
                  onClick={() => handleToggleMap(cfg)}
                >
                  <p>
                    <strong>Dataset:</strong> {cfg.dataset}
                  </p>
                  <p>
                    <strong>Config File:</strong> {cfg.config_filename}
                  </p>
                  <p>
                    <strong>Column:</strong> {cfg.column}
                  </p>
                  <p>
                    <strong>Style Type:</strong> {cfg.styleConfig?.type || "-"}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default ThematicMaps;
