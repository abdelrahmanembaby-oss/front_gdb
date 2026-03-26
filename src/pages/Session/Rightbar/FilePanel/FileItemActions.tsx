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
  FaTrash,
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
          <FaEllipsisH size={14} />
        </button>
      </DropdownTrigger>
      <DropdownMenu aria-label="File Actions">
        {isTableFile && (
          <DropdownItem
            key={`${file.name}-view-table`}
            startContent={<FaTable />}
            onPress={onViewTable}
          >
            View Table
          </DropdownItem>
        )}

        <DropdownItem
          key={`${file.name}-view-metadata`}
          startContent={<FaInfoCircle />}
          onPress={onViewMetadata}
        >
          View Metadata
        </DropdownItem>

        {canZoom && onZoomToLayer && (
          <DropdownItem
            key={`${file.name}-zoom-layer`}
            startContent={<FaCrosshairs />}
            onPress={onZoomToLayer}
          >
            Zoom to Layer
          </DropdownItem>
        )}

        <DropdownItem
          key={`${file.name}-rename`}
          startContent={<FaPen />}
          onPress={onRename}
        >
          Rename
        </DropdownItem>

        <DropdownItem
          key={`${file.name}-download`}
          startContent={<FaDownload />}
          onPress={onDownload}
        >
          Download
        </DropdownItem>

        <DropdownItem
          key={`${file.name}-delete`}
          startContent={<FaTrash />}
          className="text-danger"
          color="danger"
          onPress={onDelete}
        >
          Delete Asset
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
};
