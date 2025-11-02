import React from "react";
import { AiOutlineFile } from "react-icons/ai";
import { BsGrid3X3Gap } from "react-icons/bs";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { TbVectorTriangle } from "react-icons/tb";
import { useDispatch, useSelector } from "react-redux";
import { addLayer, removeLayer, selectSelectedLayers, setIsExpanded } from "../../../../redux/slices/mapSlice";
import type { UploadedFile } from "../../../../types/UploadedFile";
import type { MapLayer } from "../../../../types/map.types";
import { MAP_FILE_EXTS, RASTER_FILE_EXTS, TABLE_FILE_EXTS, VECTOR_FILE_EXTS } from "../../../../utils/data";
import { getBasename } from "../../../../utils/files";
import { FileItemActions } from "./FileItemActions";

interface FileItemProps {
  file: UploadedFile;
  isSelected?: boolean;
  downloadProgress: number | null;
  onViewTable: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

export const FileItem: React.FC<FileItemProps> = ({
  file,
  isSelected = false,
  downloadProgress,
  onViewTable,
  onDownload,
  onDelete,
}) => {
  const ext = "." + (file.name.split(".").pop() || "");
  const isTableFile = TABLE_FILE_EXTS.includes(ext);
  const isMapFile = MAP_FILE_EXTS.includes(ext);
  const isRasterFile = RASTER_FILE_EXTS.some((e) => file.name.toLowerCase().endsWith(e));
  const isVectorFile = VECTOR_FILE_EXTS.some((e) => file.name.toLowerCase().endsWith(e));
  const selectedLayers = useSelector(selectSelectedLayers);
  const dispatch = useDispatch();

  // Determine which icon to show
  const getFileTypeIcon = () => {
    if (isRasterFile) {
      return <BsGrid3X3Gap size={14} className="text-purple-600" title="Raster" />;
    }
    if (isVectorFile) {
      return <TbVectorTriangle size={14} className="text-green-600" title="Vector" />;
    }
    return <AiOutlineFile size={14} className="text-gray-500" title="File" />;
  };


  const toggleSelection = (file: UploadedFile) => {
    const isRaster = RASTER_FILE_EXTS.some((ext) =>
      file.name.toLowerCase().endsWith(ext)
    );

    const layerType: MapLayer["layerType"] = isRaster ? "raster" : "vector";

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
    <li className="bg-gray-50 p-2 rounded-md border border-gray-200">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-2">
          {isMapFile && (
            <button
              onClick={() => toggleSelection(file)}
              className="cursor-pointer text-gray-500 hover:text-blue-600"
            >
              {isSelected ? <FaEye size={13} /> : <FaEyeSlash size={13} />}
            </button>
          )}
          {getFileTypeIcon()}
          <span className="cursor-pointer text-blue-600 text-xs break-all">
            {getBasename(file.name)}
          </span>
        </div>

        <FileItemActions
          file={file}
          isTableFile={isTableFile}
          downloadProgress={downloadProgress}
          onViewTable={onViewTable}
          onDownload={onDownload}
          onDelete={onDelete}
        />
      </div>

      {downloadProgress != null && (
        <div className="mt-2 w-full h-2 bg-gray-200 rounded">
          <div
            className="h-2 bg-blue-500 rounded transition-all duration-300"
            style={{ width: `${downloadProgress}%` }}
          />
        </div>
      )}
    </li>
  );
};
