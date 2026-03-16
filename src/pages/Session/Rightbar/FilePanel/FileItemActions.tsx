import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import React from "react";
import {
  FaCrosshairs,
  FaDownload,
  FaEllipsisH,
  FaInfoCircle,
  FaPen,
  FaTable,
  FaTrash
} from "react-icons/fa";
import type { SessionFile } from "../../../../types/session.types";

interface FileItemActionsProps {
  file: SessionFile;
  isTableFile: boolean;
  canZoom?: boolean;
  onViewTable: () => void;
  onViewMetadata: () => void;
  onDownload: () => void;
  onRename: () => void;
  onDelete: () => void;
  onZoomToLayer?: () => void;
}

export const FileItemActions: React.FC<FileItemActionsProps> = ({
  file,
  isTableFile,
  canZoom = false,
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
  onZoomToLayer,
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
          key={`${file.name}-view-metadata`}
          startContent={<FaInfoCircle />}
          onClick={onViewMetadata}
        >
          View Metadata
        </DropdownItem>

        {canZoom && onZoomToLayer && (
          <DropdownItem
            key={`${file.name}-zoom-layer`}
            startContent={<FaCrosshairs />}
            onClick={onZoomToLayer}
          >
            Zoom to Layer
          </DropdownItem>
        )}

        <DropdownItem
          key={`${file.name}-rename`}
          startContent={<FaPen />}
          onClick={onRename}
        >
          Rename
        </DropdownItem>

        {/* Hide download for logical assets until materialization is implemented */}
        {!file.metadata?.definition?.is_logical && !file.metadata?.is_logical && (
          <DropdownItem
            key={`${file.name}-download`}
            startContent={<FaDownload />}
            onClick={onDownload}
          >
            Download
          </DropdownItem>
        )}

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
