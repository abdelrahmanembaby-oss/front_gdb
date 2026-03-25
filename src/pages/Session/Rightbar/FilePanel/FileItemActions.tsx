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
  FaUndo,
} from "react-icons/fa";
import type { SessionFile } from "../../../../types/session.types";

interface FileItemActionsProps {
  file: SessionFile;
  isTableFile: boolean;
  canZoom?: boolean;
  isTransformed?: boolean;
  onViewTable: () => void;
  onViewMetadata: () => void;
  onDownload: () => void;
  onRename: () => void;
  onDelete: () => void;
  onZoomToLayer?: () => void;
  onResetView?: () => void;
}

export const FileItemActions: React.FC<FileItemActionsProps> = ({
  file,
  isTableFile,
  canZoom = false,
  isTransformed = false,
  onViewTable,
  onViewMetadata,
  onDownload,
  onRename,
  onDelete,
  onZoomToLayer,
  onResetView,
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

        {isTransformed && onResetView && (
          <DropdownItem
            key={`${file.name}-reset-view`}
            startContent={<FaUndo />}
            className="text-amber-600"
            onPress={onResetView}
          >
            Reset to Original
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
          className="text-danger"
          startContent={<FaTrash />}
          onPress={onDelete}
        >
          Delete
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
};
