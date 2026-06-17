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
  FaFileExport,
  FaArchive,
  FaInfoCircle,
  FaPen,
  FaLocationArrow,
  FaTable,
  FaTrash,
} from "react-icons/fa";
import type { SessionFile } from "../../../../types/session.types";
import { useFilePanelContext } from "./FilePanelContext";

interface FileItemActionsProps {
  file: SessionFile;
  isTableFile: boolean;
  canZoom?: boolean;
  onZoomToLayer?: () => void;
}

export const FileItemActions: React.FC<FileItemActionsProps> = ({
  file,
  isTableFile,
  canZoom = false,
  onZoomToLayer,
}) => {
  const {
    onViewTable,
    onViewMetadata,
    onDownload,
    onExport,
    onRebuildContainer,
    onRename,
    onDelete,
    onAssignCrs,
  } = useFilePanelContext();

  const isUsable = file.status === "ready";
  const isMetadataOnly = file.metadata?.processing_capability === "metadata_only";
  const isContainer =
    file.asset_role === "container" ||
    Boolean(file.metadata?.container_type && !file.container_asset_id);
  const isFileGdbContainer =
    isContainer &&
    (String(file.file_format || "").toLowerCase() === "filegdb" ||
      String(file.metadata?.container_type || "").toLowerCase() === "filegdb");
  const hasAttachmentDownload = file.metadata?.attachment_download_available === true;
  const canDownload = isUsable && (!isMetadataOnly || hasAttachmentDownload);
  const canExport =
    isUsable &&
    !isMetadataOnly &&
    !isContainer &&
    (file.kind === "vector" || file.kind === "raster" || file.kind === "tabular");
  const needsCrs =
    file.status === "action_required" &&
    (file.blocking_issues || []).some((issue) => issue.code === "missing_crs");

  return (
    <Dropdown>
      <DropdownTrigger>
        <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
          <FaEllipsisH size={14} />
        </button>
      </DropdownTrigger>
      <DropdownMenu aria-label="File Actions">
        {needsCrs && (
          <DropdownItem
            key={`${file.name}-assign-crs`}
            startContent={<FaLocationArrow />}
            onPress={() => onAssignCrs(file)}
            className="text-danger"
            color="danger"
          >
            Assign CRS
          </DropdownItem>
        )}

        {isTableFile && isUsable && (
          <DropdownItem
            key={`${file.name}-view-table`}
            startContent={<FaTable />}
            onPress={() => onViewTable(file)}
          >
            View Table
          </DropdownItem>
        )}

        <DropdownItem
          key={`${file.name}-view-metadata`}
          startContent={<FaInfoCircle />}
          onPress={() => onViewMetadata(file)}
        >
          View Metadata
        </DropdownItem>

        {canZoom && isUsable && onZoomToLayer && (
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
          onPress={() => onRename(file)}
        >
          Rename
        </DropdownItem>

        {canExport && (
          <DropdownItem
            key={`${file.name}-export`}
            startContent={<FaFileExport />}
            onPress={() => onExport(file)}
          >
            Export
          </DropdownItem>
        )}

        {isFileGdbContainer && isUsable && (
          <DropdownItem
            key={`${file.name}-rebuild-gdb`}
            startContent={<FaArchive />}
            onPress={() => onRebuildContainer(file)}
          >
            Build updated GDB
          </DropdownItem>
        )}

        {canDownload && (
          <DropdownItem
            key={`${file.name}-download`}
            startContent={<FaDownload />}
            onPress={() => onDownload(file)}
          >
            {isFileGdbContainer ? "Download original GDB" : hasAttachmentDownload ? "Download attachments" : "Download"}
          </DropdownItem>
        )}

        <DropdownItem
          key={`${file.name}-delete`}
          startContent={<FaTrash />}
          className="text-danger"
          color="danger"
          onPress={() => onDelete(file)}
        >
          Delete
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
};
