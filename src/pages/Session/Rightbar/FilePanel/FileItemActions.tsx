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
  FaTable,
  FaTrash
} from "react-icons/fa";
import type { UploadedFile } from "../../../../types/UploadedFile";

interface FileItemActionsProps {
  file: UploadedFile;
  isTableFile: boolean;
  downloadProgress: number | null;
  onViewTable: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

export const FileItemActions: React.FC<FileItemActionsProps> = ({
  file,
  isTableFile,
  downloadProgress,
  onViewTable,
  onDownload,
  onDelete,
}) => {
  return (
    <Dropdown>
      <DropdownTrigger>
        <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
          <FaEllipsisH size={13} />
        </button>
      </DropdownTrigger>
      <DropdownMenu aria-label="File actions">
        {isTableFile && (
          <DropdownItem
            key={`${file.name}-view-table`}
            startContent={<FaTable />}
            onClick={onViewTable}
          >
            View Table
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