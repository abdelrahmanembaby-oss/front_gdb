import React from "react";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import type { UploadedFile } from "../../../../types/UploadedFile";
import { MAP_FILE_EXTS, TABLE_FILE_EXTS } from "../../../../utils/data";
import { FileItemActions } from "./FileItemActions";
import { getBasename } from "../../../../utils/files";

interface FileItemProps {
  file: UploadedFile;
  isTemp?: boolean;
  isSelected?: boolean;
  downloadProgress: number | null;
  onToggleSelection: () => void;
  onViewTable: () => void;
  onViewMap: () => void;
  onMakePermanent: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

export const FileItem: React.FC<FileItemProps> = ({
  file,
  isTemp = false,
  isSelected = false,
  downloadProgress,
  onToggleSelection,
  onViewTable,
  onViewMap,
  onMakePermanent,
  onDownload,
  onDelete,
}) => {
  const ext = "." + (file.name.split(".").pop() || "");
  const isTableFile = TABLE_FILE_EXTS.includes(ext);
  const isMapFile = MAP_FILE_EXTS.includes(ext);
  const isHtmlMapFile = ext === ".html" && file.name.startsWith("maps/");

  return (
    <li className="bg-gray-50 p-2 rounded-md border border-gray-200">
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-2">
          {isMapFile && (
            <button
              onClick={onToggleSelection}
              className="text-gray-500 hover:text-blue-600"
            >
              {isSelected ? <FaEye /> : <FaEyeSlash />}
            </button>
          )}
          <span className="text-blue-600 text-sm break-all">
            {getBasename(file.name)}
          </span>
        </div>

        <FileItemActions
          file={file}
          isTemp={isTemp}
          isTableFile={isTableFile}
          isHtmlMapFile={isHtmlMapFile}
          downloadProgress={downloadProgress}
          onViewTable={onViewTable}
          onViewMap={onViewMap}
          onMakePermanent={onMakePermanent}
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
