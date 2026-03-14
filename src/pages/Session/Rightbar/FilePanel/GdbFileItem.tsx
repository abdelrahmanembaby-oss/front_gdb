import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import {
  FaChevronDown,
  FaChevronRight,
  FaCrosshairs,
  FaDatabase,
  FaDownload,
  FaEllipsisH,
  FaEye,
  FaEyeSlash,
  FaInfoCircle,
  FaPen,
  FaTable,
  FaTrash,
} from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import {
  addLayer,
  removeLayer,
  selectSelectedLayers,
  setIsExpanded,
} from "../../../../redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import type { SessionFile } from "../../../../types/session.types";
import { FILE_TYPE_ICONS } from "../../../../utils/data";
import { getStem } from "../../../../utils/files";
import { encodeGdbLayerName } from "../../../../utils/gdb";
import { LayerType } from "@/constants/layerTypes";

interface GdbFileItemProps {
  file: SessionFile;
  onViewTable: (file: SessionFile) => void;
  onViewMetadata: (file: SessionFile) => void;
  onDownload: (file: SessionFile) => void;
  onRename: (file: SessionFile) => void;
  onDelete: (file: SessionFile) => void;
}

const GdbLayerItem: React.FC<{
  gdbPath: string;
  assetId: string;
  layerName: string;
  size?: string;
  isTemp: boolean;
  metadata?: any;
  onViewTable: (file: SessionFile) => void;
  onViewMetadata: (file: SessionFile) => void;
}> = ({ gdbPath, assetId, layerName, size, isTemp, metadata, onViewTable, onViewMetadata }) => {
  const dispatch = useDispatch();
  const { zoomToLayer } = useZoomToLayer();
  const queryClient = useQueryClient();
  const { id: sessionId } = useParams<{ id: string }>();
  const selectedLayers = useSelector(selectSelectedLayers);

  const layerKey = useMemo(
    () => encodeGdbLayerName(gdbPath, layerName),
    [gdbPath, layerName]
  );

  const isSelected = selectedLayers.some(
    (layer) => layer.assetId === assetId && layer.name === layerKey && layer.layerType === LayerType.VECTOR
  );
  const VectorIcon = FILE_TYPE_ICONS.VECTOR.icon;

  const toggleSelection = async () => {
    if (isSelected) {
      dispatch(removeLayer({ name: layerKey, assetId, layerType: LayerType.VECTOR }));
      return;
    }
    const queryKey = ["vector", assetId, sessionId];
    const queryState = queryClient.getQueryState(queryKey);
    if (queryState?.status === "error") {
      await queryClient.invalidateQueries({ queryKey });
    }
    dispatch(addLayer({ name: layerKey, assetId, layerType: LayerType.VECTOR }));
    dispatch(setIsExpanded(true));
  };

  const handleViewTable = () => {
    onViewTable({ name: layerKey, asset_id: assetId, size: "", is_temp: isTemp, metadata });
  };

  const handleViewMetadata = () => {
    onViewMetadata({ name: layerKey, asset_id: assetId, size: "", is_temp: isTemp, metadata });
  };

  const handleZoomToLayer = () => {
    zoomToLayer({ layerType: LayerType.VECTOR, assetId, name: layerKey, metadata });
  };

  return (
    <li className="bg-white p-1.5 rounded-md border border-gray-100">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-1.5 min-w-0">
          <button
            onClick={toggleSelection}
            className="flex-shrink-0 cursor-pointer text-gray-500 hover:text-blue-600"
            title={isSelected ? "Hide layer" : "Show layer"}
          >
            {isSelected ? <FaEye size={12} /> : <FaEyeSlash size={12} />}
          </button>
          <div className="flex-shrink-0 text-gray-500">
            <VectorIcon
              size={12}
              className={FILE_TYPE_ICONS.VECTOR.className}
              title="Vector"
            />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-medium text-gray-800 truncate" title={layerName}>
              {layerName}
            </span>
            <div className="flex items-center text-[10px] text-gray-500 gap-1">
              {size && <><span>{size}</span><span className="w-0.5 h-0.5 rounded-full bg-gray-400" /></>}
              <span>Vector</span>
            </div>
          </div>
        </div>

        <Dropdown>
          <DropdownTrigger>
            <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
              <FaEllipsisH size={12} />
            </button>
          </DropdownTrigger>
          <DropdownMenu aria-label="Layer actions">
            <DropdownItem
              key={`${layerKey}-view-table`}
              startContent={<FaTable />}
              onClick={handleViewTable}
            >
              View Table
            </DropdownItem>
            <DropdownItem
              key={`${layerKey}-view-metadata`}
              startContent={<FaInfoCircle />}
              onClick={handleViewMetadata}
            >
              View Metadata
            </DropdownItem>
            <DropdownItem
              key={`${layerKey}-zoom-layer`}
              startContent={<FaCrosshairs />}
              onClick={handleZoomToLayer}
            >
              Zoom to Layer
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </div>
    </li>
  );
};

export const GdbFileItem: React.FC<GdbFileItemProps> = ({
  file,
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const [isOpen, setIsOpen] = useState(false);

  const { data: layers = [], isLoading } = useQuery<{ layer_name: string; asset_id: string; size?: string; metadata?: any }[]>({
    queryKey: ["gdb-layers", sessionId, file.asset_id],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files/gdb/layers", {
        params: { session_id: sessionId, asset_id: file.asset_id },
      });
      return Array.isArray(res.data.layers) ? res.data.layers : [];
    },
    enabled: !!sessionId && isOpen,
  });
  return (
    <li className="bg-gray-50 p-1.5 rounded-md">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-1.5 min-w-0">
          <button
            onClick={() => setIsOpen((prev) => !prev)}
            className="flex-shrink-0 cursor-pointer text-gray-500 hover:text-gray-700"
            title={isOpen ? "Hide layers" : "Show layers"}
          >
            {isOpen ? <FaChevronDown size={12} /> : <FaChevronRight size={12} />}
          </button>

          <div className="flex-shrink-0">
            <FaDatabase
              size={13}
              className="text-amber-600"
              title={file.file_format === "gpkg" ? "GeoPackage" : "Geodatabase"}
            />
          </div>

          <div className="flex flex-col min-w-0">
            <span className="text-xs font-medium text-gray-800 truncate" title={file.name}>
              {getStem(file.name)}
            </span>
            <div className="flex items-center text-[10px] text-gray-500 gap-1">
              <span>{file.size}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-gray-400" />
              <span>{file.file_format === "gpkg" ? "GeoPackage" : "Geodatabase"}</span>
            </div>
          </div>
        </div>

        <Dropdown>
          <DropdownTrigger>
            <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
              <FaEllipsisH size={13} />
            </button>
          </DropdownTrigger>
          <DropdownMenu aria-label="GDB actions">
            <DropdownItem
              key={`${file.name}-view-metadata`}
              startContent={<FaInfoCircle />}
              onClick={() => onViewMetadata(file)}
            >
              View Metadata
            </DropdownItem>
            <DropdownItem
              key={`${file.name}-zoom-layer`}
              startContent={<FaCrosshairs />}
              onClick={() => zoomToLayer({ layerType: LayerType.VECTOR, assetId: file.asset_id, name: file.name, metadata: file.metadata })}
            >
              Zoom to Layer
            </DropdownItem>
            <DropdownItem
              key={`${file.name}-download`}
              startContent={<FaDownload />}
              onClick={() => onDownload(file)}
            >
              Download GDB
            </DropdownItem>
            <DropdownItem
              key={`${file.name}-rename`}
              startContent={<FaPen />}
              onClick={() => onRename(file)}
            >
              Rename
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

      {isOpen && (
        <div className="mt-2 pl-5">
          {isLoading ? (
            <p className="text-xs text-gray-400">Loading layers...</p>
          ) : layers.length === 0 ? (
            <p className="text-xs text-gray-400">No layers found.</p>
          ) : (
            <ul className="space-y-1.5">
              {layers.map((layer) => (
                <GdbLayerItem
                  key={`${file.asset_id}-${layer.layer_name}`}
                  gdbPath={file.name}
                  assetId={layer.asset_id}
                  layerName={layer.layer_name}
                  size={layer.size}
                  isTemp={file.is_temp}
                  metadata={layer.metadata}
                  onViewTable={onViewTable}
                  onViewMetadata={(f) => {
                    // Enrich with layer metadata if available
                    onViewMetadata({ ...f, metadata: layer.metadata });
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
};
