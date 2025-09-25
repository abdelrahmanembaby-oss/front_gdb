import {
  addToast,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Skeleton,
} from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import {
  FaDownload,
  FaEllipsisH,
  FaMap,
  FaTable,
  FaTrash,
} from "react-icons/fa";
import { FiX } from "react-icons/fi";
import { useParams } from "react-router-dom";
import api from "../../../axios/Axios";
import HtmlMapPopup from "../../../components/HtmlMapPopup";
import type { PanelType } from "../../../types/PanelType";
import type { UploadedFile } from "../../../types/UploadedFile";
import { SUPPORTED_FORMATS } from "../../../utils/data";
import MapModal from "./MapModal";
import TableModal from "./TableModal";

interface FilePanelProps {
  onFileListUpdate: (files: UploadedFile[]) => void;
  togglePanel: (panel: PanelType) => void;
}

interface MapFile {
  fullPath: string;
  displayName: string;
  modified?: string;
}

type FilesPayloadItem =
  | string
  | { name: string; modified?: string; [k: string]: any };
type FilesApiShape = { files: FilesPayloadItem[] } | FilesPayloadItem[];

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
  ".grb",
  ".grb2",
  ".img",
  ".zarr",
];

const getFamily = (ext: string): string | undefined => {
  return Object.entries(SUPPORTED_FORMATS).find(
    ([_, info]) =>
      ext === info?.primaryExt ||
      info?.required?.includes(ext) ||
      info?.optional?.includes(ext)
  )?.[0];
};

const groupPrimaryFiles = (fileList: UploadedFile[]): UploadedFile[] => {
  const grouped: Record<string, UploadedFile[]> = {};

  for (const file of fileList) {
    const parts = file.name.split(".");
    if (parts.length < 2) continue;
    const ext = "." + parts.pop()!;
    const base = parts.join(".");
    const family = getFamily(ext);

    if (!grouped[base]) grouped[base] = [];
    const familyInfo = family ? SUPPORTED_FORMATS[family] : null;

    if (familyInfo) {
      if (ext === familyInfo.primaryExt) {
        grouped[base].push(file);
      }
    } else {
      grouped[base].push(file);
    }
  }

  return Object.values(grouped)
    .flat()
    .sort((a, b) => a.name.localeCompare(b.name));
};

const FilePanel: React.FC<FilePanelProps> = ({
  onFileListUpdate,
  togglePanel,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const [downloadProgress, setDownloadProgress] = useState<
    Record<string, number | null>
  >({});
  const queryClient = useQueryClient();

  const [selectedHtmlFile, setSelectedHtmlFile] = useState<MapFile | null>(
    null
  );

  // Modal states
  const [selectedTableFile, setSelectedTableFile] =
    useState<UploadedFile | null>(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);
  const [selectedMapFile, setSelectedMapFile] = useState<UploadedFile | null>(
    null
  );
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  // Fetch files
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
      const grouped = groupPrimaryFiles(res.data.files || []);
      onFileListUpdate(grouped);
      return grouped;
    },
    enabled: !!sessionId,
  });

  const toArray = (payload: FilesApiShape | any): FilesPayloadItem[] => {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload as FilesPayloadItem[];
    if (Array.isArray(payload.files))
      return payload.files as FilesPayloadItem[];
    return [];
  };
  const toName = (item: FilesPayloadItem): string =>
    typeof item === "string" ? item : item?.name;

  const toModified = (item: FilesPayloadItem): string | undefined =>
    typeof item === "string" ? undefined : item?.modified;

  const fetchTempFiles = async (): Promise<MapFile[]> => {
    const { data } = await api.get("/visualizations/files", {
      params: { session_id: sessionId },
    });

    return toArray(data)
      .map((it): MapFile | null => {
        const name = toName(it);
        if (!name) return null;
        return {
          fullPath: name,
          displayName: name.split("/").pop() || name,
          modified: toModified(it),
        };
      })
      .filter((x): x is MapFile => !!x)
      .sort((a, b) => {
        if (a.modified && b.modified) {
          return (
            new Date(b.modified).getTime() - new Date(a.modified).getTime()
          );
        }
        return a.displayName.localeCompare(b.displayName);
      });
  };

  const { data: tempFiles = [], isLoading: loadingTempFiles } = useQuery({
    queryKey: ["tempFiles", sessionId],
    queryFn: fetchTempFiles,
    enabled: !!sessionId,
  });

  const triggerDownload = async (filename: string) => {
    setDownloadProgress((prev) => ({ ...prev, [filename]: 0 }));
    try {
      const response = await api.get("/files/download", {
        params: { session_id: sessionId, filename },
        responseType: "blob",
        onDownloadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total
            );
            setDownloadProgress((prev) => ({ ...prev, [filename]: percent }));
          }
        },
      });

      const blobUrl = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;

      const contentDisposition = response.headers["content-disposition"];
      let downloadFilename = filename;
      if (contentDisposition) {
        const match = contentDisposition.match(
          /filename[*]?=['"]?([^'";]+)['"]?/
        );
        if (match) downloadFilename = match[1];
      }

      anchor.download = downloadFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Download error:", err);
    } finally {
      setTimeout(() => {
        setDownloadProgress((prev) => ({ ...prev, [filename]: null }));
      }, 500);
    }
  };

  const handleDelete = async (filename: string, isTemp = false) => {
    try {
      await api.delete("/files", {
        params: { session_id: sessionId, filename },
      });

      if (isTemp) {
        queryClient.setQueryData<MapFile[]>(["tempFiles", sessionId], (old) => {
          if (!old) return [];
          return old.filter((f) => f.fullPath !== filename);
        });
      } else {
        queryClient.setQueryData<UploadedFile[]>(
          ["files", sessionId],
          (old) => {
            if (!old) return [];
            const updated = old.filter((f) => f.name !== filename);
            onFileListUpdate(updated);
            return updated;
          }
        );
      }

      addToast({ title: "File Deleted", color: "success" });

      setDownloadProgress((prev) => {
        const copy = { ...prev };
        delete copy[filename];
        return copy;
      });
    } catch (error) {
      console.error("Error deleting file:", error);
    }
  };

  const handleViewTable = (file: UploadedFile) => {
    setSelectedTableFile(file);
    setIsTableModalOpen(true);
  };

  const handleViewMap = (file: UploadedFile) => {
    setSelectedMapFile(file);
    setIsMapModalOpen(true);
  };

  const closeTableModal = () => {
    setSelectedTableFile(null);
    setIsTableModalOpen(false);
  };

  const closeMapModal = () => {
    setSelectedMapFile(null);
    setIsMapModalOpen(false);
  };

  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b">
        <h2 className="text-lg font-semibold">Data Catalog</h2>
        <button
          onClick={() => togglePanel(null)}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
          title="Collapse"
        >
          <FiX />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading || isFetching ? (
          <ul className="space-y-2">
            {[1, 2, 3].map((i) => (
              <li key={i} className="flex flex-col space-y-2">
                <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
                <Skeleton className="h-3 w-full rounded-md bg-default-200" />
              </li>
            ))}
          </ul>
        ) : files.length === 0 ? (
          <p className="text-gray-400">No files uploaded.</p>
        ) : (
          <ul className="space-y-2">
            {files.map((file, index) => {
              const ext = "." + (file.name.split(".").pop() || "");
              const isTableFile = TABLE_FILE_EXTS.includes(ext);
              const isMapFile = MAP_FILE_EXTS.includes(ext);

              return (
                <li
                  key={index}
                  className="bg-gray-50 p-2 rounded-md border border-gray-200"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-blue-600 text-sm break-all">
                      {file.name.split("/").pop()}
                    </span>

                    <Dropdown>
                      <DropdownTrigger>
                        <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
                          <FaEllipsisH />
                        </button>
                      </DropdownTrigger>
                      <DropdownMenu aria-label="File actions">
                        {isTableFile && (
                          <DropdownItem
                            key="view-table"
                            startContent={<FaTable className="text-gray-600" />}
                            onClick={() => handleViewTable(file)}
                          >
                            View Table
                          </DropdownItem>
                        )}
                        {isMapFile && (
                          <DropdownItem
                            key="view-map"
                            startContent={<FaMap className="text-gray-600" />}
                            onClick={() => handleViewMap(file)}
                          >
                            View Map
                          </DropdownItem>
                        )}
                        <DropdownItem
                          key="download"
                          startContent={
                            <FaDownload className="text-gray-600" />
                          }
                          onClick={() => triggerDownload(file.name)}
                        >
                          {downloadProgress[file.name] &&
                          downloadProgress[file.name]! < 100
                            ? `Downloading (${downloadProgress[file.name]}%)`
                            : "Download"}
                        </DropdownItem>
                        <DropdownItem
                          key="delete"
                          className="text-danger"
                          startContent={<FaTrash className="text-red-600" />}
                          onClick={() => handleDelete(file.name)}
                        >
                          Delete
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                  </div>

                  {/* Progress bar shown below file */}
                  {downloadProgress[file.name] !== null &&
                    downloadProgress[file.name] !== undefined && (
                      <div className="mt-2 w-full h-2 bg-gray-200 rounded">
                        <div
                          className="h-2 bg-blue-500 rounded transition-all duration-300"
                          style={{ width: `${downloadProgress[file.name]}%` }}
                        />
                      </div>
                    )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">
            Temporary Files
          </h3>
          {loadingTempFiles ? (
            <ul className="space-y-2">
              {[1, 2, 3].map((i) => (
                <li key={i} className="flex flex-col space-y-2">
                  <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
                  <Skeleton className="h-3 w-full rounded-md bg-default-200" />
                </li>
              ))}
            </ul>
          ) : tempFiles.length === 0 ? (
            <p className="text-gray-400 text-sm">No temporary files.</p>
          ) : (
            <ul className="space-y-2">
              {tempFiles.map((file, index) => (
                <li
                  key={index}
                  className="bg-gray-50 p-2 rounded-md border border-gray-200"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-blue-600 text-sm break-all">
                      {file.displayName}
                    </span>
                    <Dropdown>
                      <DropdownTrigger>
                        <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
                          <FaEllipsisH />
                        </button>
                      </DropdownTrigger>
                      <DropdownMenu aria-label="Temporary file actions">
                        <DropdownItem
                          startContent={<FaMap className="text-gray-600" />}
                          onClick={() => setSelectedHtmlFile(file)}
                        >
                          View Map
                        </DropdownItem>

                        <DropdownItem
                          key="download"
                          startContent={
                            <FaDownload className="text-gray-600" />
                          }
                          onClick={() => triggerDownload(file.fullPath)}
                        >
                          {downloadProgress[file.fullPath] &&
                          downloadProgress[file.fullPath]! < 100
                            ? `Downloading (${
                                downloadProgress[file.fullPath]
                              }%)`
                            : "Download"}
                        </DropdownItem>

                        <DropdownItem
                          key="delete"
                          className="text-danger"
                          startContent={<FaTrash className="text-red-600" />}
                          onClick={() => handleDelete(file.fullPath, true)}
                        >
                          Delete
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                  </div>

                  {/* Progress bar shown below file (like normal files) */}
                  {downloadProgress[file.fullPath] !== null &&
                    downloadProgress[file.fullPath] !== undefined && (
                      <div className="mt-2 w-full h-2 bg-gray-200 rounded">
                        <div
                          className="h-2 bg-blue-500 rounded transition-all duration-300"
                          style={{
                            width: `${downloadProgress[file.fullPath]}%`,
                          }}
                        />
                      </div>
                    )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {selectedHtmlFile && (
        <HtmlMapPopup
          filename={selectedHtmlFile.fullPath}
          onClose={() => setSelectedHtmlFile(null)}
        />
      )}

      {/* Modals */}
      <TableModal
        file={selectedTableFile}
        isOpen={isTableModalOpen}
        onClose={closeTableModal}
      />

      <MapModal
        file={selectedMapFile}
        isOpen={isMapModalOpen}
        onClose={closeMapModal}
      />
    </div>
  );
};

export default FilePanel;
