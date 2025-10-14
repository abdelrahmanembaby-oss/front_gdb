import {
  addToast,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Skeleton,
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosProgressEvent } from "axios";
import React, { useState } from "react";
import {
  FaDownload,
  FaEllipsisH,
  FaEye,
  FaEyeSlash,
  FaMap,
  FaTable,
  FaTrash,
} from "react-icons/fa";
import { FiX } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../axios/Axios";
import HtmlMapPopup from "../../../components/HtmlMapPopup";
import { useAuth } from "../../../hooks/useAuth";
import {
  selectSelectedLayers,
  setIsExpanded,
  setSelectedLayers,
  setTargetLayerForFit,
} from "../../../redux/slices/mapSlice";
import type { PanelType } from "../../../types/PanelType";
import type { UploadedFile } from "../../../types/UploadedFile";
import filterToPrimaryFiles from "../../../utils/filterToPrimaryFiles";
import TableModal from "./TableModal";

const TABLE_FILE_EXTS = [
  ".csv",
  ".geojson",
  ".shp",
  ".gpkg",
  ".kml",
  ".xyz",
  ".parquet",
  ".nc",
  ".zarr",
];

const MAP_FILE_EXTS = [
  ".geojson",
  ".shp",
  ".gpkg",
  ".kml",
  ".xyz",
  ".nc",
  ".tif",
  ".tiff",
  ".jp2",
  ".img",
  ".zarr",
];

interface FilePanelProps {
  onFileListUpdate: (files: UploadedFile[]) => void;
  togglePanel: (panel: PanelType) => void;
}

const FilePanel: React.FC<FilePanelProps> = ({
  onFileListUpdate,
  togglePanel,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const selectedLayers = useSelector(selectSelectedLayers);
  const dispatch = useDispatch();
  const [downloadProgress, setDownloadProgress] = useState<
    Record<string, number | null>
  >({});
  const [selectedTableFile, setSelectedTableFile] =
    useState<UploadedFile | null>(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);

  const { isAuthenticated } = useAuth();

  // Map selection
  const [selectedHtmlFile, setSelectedHtmlFile] = useState<UploadedFile | null>(
    null
  );

  // --- Fetch files ---
  const {
    data: files = [],
    isLoading,
    isFetching,
  } = useQuery<UploadedFile[]>({
    queryKey: ["files", sessionId],
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId },
      });
      onFileListUpdate(res.data.files || []);
      return res.data.files || [];
    },
    enabled: isAuthenticated && !!sessionId,
  });

  const fetchTempFiles = async (): Promise<UploadedFile[]> => {
    if (!sessionId) return [];
    const { data } = await api.get("/visualizations/files", {
      params: { session_id: sessionId },
    });
    return data?.files || [];
  };

  const { data: tempFiles = [], isLoading: loadingTempFiles } = useQuery({
    queryKey: ["tempFiles", sessionId],
    queryFn: fetchTempFiles,
    enabled: isAuthenticated && !!sessionId,
  });

  const triggerDownload = async (filename: string) => {
    setDownloadProgress((prev) => ({ ...prev, [filename]: 0 }));
    try {
      const response = await api.get("/files/download", {
        params: { session_id: sessionId, filename },
        responseType: "blob",
        onDownloadProgress: (e: AxiosProgressEvent) => {
          if (typeof e.total === "number" && e.total > 0) {
            const total = e.total;
            setDownloadProgress((prev) => ({
              ...prev,
              [filename]: Math.round((e.loaded * 100) / total),
            }));
          }
        },
      });

      // Extract filename from Content-Disposition header if present
      let downloadFilename = filename;
      const contentDisposition = response.headers["content-disposition"];
      if (contentDisposition) {
        const match = contentDisposition.match(
          /filename\*?=(?:UTF-8'')?"?([^"]+)"?/i
        );
        if (match && match[1]) {
          downloadFilename = decodeURIComponent(match[1]);
        }
      }

      const blobUrl = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = downloadFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(
        () => setDownloadProgress((prev) => ({ ...prev, [filename]: null })),
        500
      );
    }
  };

  const handleDelete = async (filename: string, isTemp = false) => {
    try {
      await api.delete("/files", {
        params: { session_id: sessionId, filename },
      });

      // First, update selected layers state
      const wasSelected = selectedLayers.some((f) => f.name === filename);
      if (wasSelected) {
        const newSelectedLayers = selectedLayers.filter(
          (f) => f.name !== filename
        );
        dispatch(setSelectedLayers(newSelectedLayers));
        dispatch(setIsExpanded(!!newSelectedLayers.length));
      }

      // Then update file lists
      if (isTemp) {
        queryClient.setQueryData<UploadedFile[]>(
          ["tempFiles", sessionId],
          (old) => (old ? old.filter((f) => f.name !== filename) : [])
        );
      } else {
        queryClient.setQueryData<UploadedFile[]>(
          ["files", sessionId],
          (old) => {
            const updated = old?.filter((f) => f.name !== filename) || [];
            onFileListUpdate(updated);
            return updated;
          }
        );
      }

      // NOW remove associated queries (only on delete)
      queryClient.removeQueries({
        predicate: (query) => {
          const key = query.queryKey as string[];
          const typeMatch = key[0] === "raster" || key[0] === "vector";
          const nameMatch = key[1] === filename;
          const sessionMatch = key[2] === sessionId;
          return typeMatch && nameMatch && sessionMatch;
        },
      });

      addToast({ title: "File Deleted", color: "success" });
      setDownloadProgress((prev) => {
        const copy = { ...prev };
        delete copy[filename];
        return copy;
      });
    } catch (err) {
      console.error(err);
      addToast({ title: "Failed to delete file", color: "danger" });
    }
  };

  const handleViewTable = (file: UploadedFile) => {
    setSelectedTableFile(file);
    setIsTableModalOpen(true);
  };

  const closeTableModal = () => {
    setSelectedTableFile(null);
    setIsTableModalOpen(false);
  };

  const toggleSelection = (file: UploadedFile) => {
    const isCurrentlySelected = selectedLayers.some(
      (f) => f.name === file.name
    );

    if (isCurrentlySelected) {
      // REMOVING/DISABLING - don't fit bounds
      const newSelected = selectedLayers.filter((f) => f.name !== file.name);
      dispatch(setSelectedLayers(newSelected));
      dispatch(setIsExpanded(!!newSelected.length));
      dispatch(setTargetLayerForFit(null)); // Clear target
    } else {
      // ADDING/ENABLING - fit bounds to this layer
      const newSelected = [...selectedLayers, file];
      dispatch(setSelectedLayers(newSelected));
      dispatch(setIsExpanded(true));
      dispatch(setTargetLayerForFit(file.name)); // Set this as target to fit
    }
  };

  // --- Render file item ---
  const renderFileItem = (file: UploadedFile, isTemp = false) => {
    const ext = "." + (file.name.split(".").pop() || "");
    const isTableFile = TABLE_FILE_EXTS.includes(ext);
    const isMapFile = MAP_FILE_EXTS.includes(ext);

    return (
      <li
        key={file.name}
        className="bg-gray-50 p-2 rounded-md border border-gray-200"
      >
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            {isMapFile && !isTemp && (
              <button
                onClick={() => toggleSelection(file)}
                className="text-gray-500 hover:text-blue-600"
              >
                {selectedLayers.some((f) => f.name === file.name) ? (
                  <FaEye />
                ) : (
                  <FaEyeSlash />
                )}
              </button>
            )}
            <span className="text-blue-600 text-sm break-all">
              {file.name.split("/").pop()}
            </span>
          </div>
          <Dropdown>
            <DropdownTrigger>
              <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
                <FaEllipsisH />
              </button>
            </DropdownTrigger>
            <DropdownMenu aria-label="File actions">
              {isTableFile && !isTemp ? (
                <DropdownItem
                  key={`${file.name}-view-table`}
                  startContent={<FaTable />}
                  onClick={() => handleViewTable(file)}
                >
                  View Table
                </DropdownItem>
              ) : null}
              {isTemp ? (
                <DropdownItem
                  startContent={<FaMap />}
                  key={`${file.name}-view-map`}
                  onClick={() => setSelectedHtmlFile(file)}
                >
                  View Map
                </DropdownItem>
              ) : null}
              <DropdownItem
                key={`${file.name}-download`}
                startContent={<FaDownload />}
                onClick={() => triggerDownload(file.name)}
              >
                {downloadProgress[file.name] &&
                  downloadProgress[file.name]! < 100
                  ? `Downloading (${downloadProgress[file.name]}%)`
                  : "Download"}
              </DropdownItem>
              <DropdownItem
                key={`${file.name}-delete`}
                className="text-danger"
                startContent={<FaTrash />}
                onClick={() => handleDelete(file.name, isTemp)}
              >
                Delete
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
        </div>
        {downloadProgress[file.name] != null && (
          <div className="mt-2 w-full h-2 bg-gray-200 rounded">
            <div
              className="h-2 bg-blue-500 rounded transition-all duration-300"
              style={{ width: `${downloadProgress[file.name]}%` }}
            />
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b border-gray-200 border-gray-200">
        <h2 className="text-lg font-semibold">Data Catalog</h2>
        <button
          onClick={() => togglePanel(null)}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
        >
          <FiX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading || isFetching ? (
          <ul className="space-y-2">
            {[1, 2, 3].map((i) => (
              <li key={i}>
                <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
              </li>
            ))}
          </ul>
        ) : files.length === 0 ? (
          <p className="text-gray-400">No files uploaded.</p>
        ) : (
          <ul className="space-y-2">
            {filterToPrimaryFiles(files).map((f) => renderFileItem(f, false))}
          </ul>
        )}

        <div className="mt-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            Temporary Files
          </h3>
          {loadingTempFiles ? (
            <ul className="space-y-2">
              {[1, 2, 3].map((i) => (
                <li key={i}>
                  <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
                </li>
              ))}
            </ul>
          ) : tempFiles.length === 0 ? (
            <p className="text-gray-400 text-sm">No temporary files.</p>
          ) : (
            <ul className="space-y-2">
              {filterToPrimaryFiles(tempFiles).map((f) =>
                renderFileItem(f, true)
              )}
            </ul>
          )}
        </div>
      </div>

      <TableModal
        file={selectedTableFile}
        isOpen={isTableModalOpen}
        onClose={closeTableModal}
      />

      {selectedHtmlFile && (
        <HtmlMapPopup
          filename={selectedHtmlFile.name}
          onClose={() => setSelectedHtmlFile(null)}
        />
      )}
    </div>
  );
};

export default FilePanel;
