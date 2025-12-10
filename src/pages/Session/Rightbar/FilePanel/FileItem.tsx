import React from "react";
import { FaEye, FaEyeSlash, FaLayerGroup, FaMap, FaFileAlt, FaTable } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import {
  addLayer,
  removeLayer,
  selectSelectedLayers,
  setIsExpanded,
} from "../../../../redux/slices/mapSlice";
import type { SessionFile } from "../../../../types/session.types";
import type { MapLayer } from "../../../../types/map.types";
import {
  RASTER_FILE_EXTS,
  TABLE_FILE_EXTS,
  VECTOR_FILE_EXTS,
} from "../../../../utils/data";
import { getBasename } from "../../../../utils/files";
import { FileItemActions } from "./FileItemActions";

interface FileItemProps {
  file: SessionFile;
  onViewTable: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

export const FileItem: React.FC<FileItemProps> = ({
  file,
  onViewTable,
  onDownload,
  onDelete,
}) => {
  const ext = "." + (file.name.split(".").pop() || "");
  const isTableFile = TABLE_FILE_EXTS.includes(ext);
  const isMapFile = !isTableFile; // Simplified for this context
  const isRasterFile = RASTER_FILE_EXTS.some((e) =>
    file.name.toLowerCase().endsWith(e)
  );
  const isVectorFile = VECTOR_FILE_EXTS.some((e) =>
    file.name.toLowerCase().endsWith(e)
  );
  
  const selectedLayers = useSelector(selectSelectedLayers);
  const dispatch = useDispatch();
  const layerType: MapLayer["layerType"] = isRasterFile ? "raster" : "vector";

  const isSelected = selectedLayers.some(
    (f) => f.name === file.name && f.layerType === layerType
  );

  // --- Style Logic ---
  // Returns colors and icon based on file type
  const getStyleConfig = () => {
    if (isRasterFile) {
        return {
            bg: "bg-purple-100",
            iconColor: "text-purple-500",
            icon: FaLayerGroup,
            typeText: "Raster",
            sizeText: "128 MB" // Placeholder as size isn't in SessionFile
        };
    } else if (isVectorFile) {
        return {
            bg: "bg-green-100",
            iconColor: "text-green-600",
            icon: FaMap,
            typeText: "Vector",
            sizeText: "12 MB"
        };
    } else if (isTableFile) {
        return {
            bg: "bg-blue-100",
            iconColor: "text-blue-600",
            icon: FaTable,
            typeText: "Table",
            sizeText: "2 MB"
        };
    }
    // Default
    return {
        bg: "bg-gray-100",
        iconColor: "text-gray-500",
        icon: FaFileAlt,
        typeText: "File",
        sizeText: "Unknown"
    };
  };

  const config = getStyleConfig();
  const IconComponent = config.icon;

  const toggleSelection = (file: SessionFile) => {
    const isCurrentlySelected = selectedLayers.some(
      (f) => f.name === file.name && f.layerType === layerType
    );
    if (isCurrentlySelected) {
      dispatch(removeLayer({ name: file.name, layerType }));
    } else {
      dispatch(addLayer({ name: file.name, layerType }));
      dispatch(setIsExpanded(true));
    }
  };

  return (
    <li className="group flex items-center justify-between p-2 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer border border-transparent hover:border-gray-100">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        
        {/* Colored Icon Box */}
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${config.bg}`}>
            <IconComponent className={`${config.iconColor}`} size={18} />
        </div>

        {/* Text Stack */}
        <div className="flex flex-col min-w-0 flex-1">
            <span 
                className="text-sm font-semibold text-gray-800 truncate" 
                title={file.name}
            >
                {getBasename(file.name)}
            </span>
            <div className="flex items-center text-[11px] text-gray-500 gap-1.5">
                {/* Simulated Size if data existed */}
                {/* <span>{config.sizeText}</span> 
                <span className="w-0.5 h-0.5 rounded-full bg-gray-400" /> */}
                <span>{config.typeText}</span>
            </div>
        </div>
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {isMapFile && (
            <button
              onClick={(e) => { e.stopPropagation(); toggleSelection(file); }}
              className={`p-1.5 rounded-md hover:bg-gray-200 transition ${isSelected ? 'text-blue-600' : 'text-gray-400'}`}
              title={isSelected ? "Hide layer" : "Show layer"}
            >
              {isSelected ? <FaEye size={14} /> : <FaEyeSlash size={14} />}
            </button>
        )}
        
        <div onClick={(e) => e.stopPropagation()}>
            <FileItemActions
            file={file}
            isTableFile={isTableFile}
            onViewTable={onViewTable}
            onDownload={onDownload}
            onDelete={onDelete}
            />
        </div>
      </div>
    </li>
  );
};