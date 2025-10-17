import type { UploadedFile } from "@/types/UploadedFile";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import React from "react";
import {
  FaDownload,
  FaEllipsisH,
  FaMap,
  FaTable,
  FaTrash,
} from "react-icons/fa";

interface FileItemActionsProps {
  file: UploadedFile;
  isTemp: boolean;
  isTableFile: boolean;
  isHtmlMapFile: boolean;
  downloadProgress: number | null;
  onViewTable: () => void;
  onViewMap: () => void;
  onMakePermanent: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

export const FileItemActions: React.FC<FileItemActionsProps> = ({
  file,
  isTemp,
  isTableFile,
  isHtmlMapFile,
  downloadProgress,
  onViewTable,
  onViewMap,
  onMakePermanent,
  onDownload,
  onDelete,
}) => {
  return (
    <Dropdown>
      <DropdownTrigger>
        <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
          <FaEllipsisH />
        </button>
      </DropdownTrigger>
      <DropdownMenu aria-label="File actions">
        {isTableFile && !isTemp && (
          <DropdownItem
            key={`${file.name}-view-table`}
            startContent={<FaTable />}
            onClick={onViewTable}
          >
            View Table
          </DropdownItem>
        )}

        {isTemp && isHtmlMapFile && (
          <DropdownItem
            startContent={<FaMap />}
            key={`${file.name}-view-map`}
            onClick={onViewMap}
          >
            View Map
          </DropdownItem>
        )}

        {isTemp && (
          <DropdownItem
            startContent={<FaMap />}
            key={`${file.name}-make-permanent`}
            onClick={onMakePermanent}
          >
            Make Permanent
          </DropdownItem>
        )}

        <DropdownItem
          key={`${file.name}-download`}
          startContent={<FaDownload />}
          onClick={onDownload}
        >
          {downloadProgress && downloadProgress < 100
            ? `Downloading (${downloadProgress}%)`
            : "Download"}
        </DropdownItem>

        <DropdownItem
          key={`${file.name}-delete`}
          className="text-danger"
          startContent={<FaTrash />}
          onClick={onDelete}
        >
          Delete
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
};