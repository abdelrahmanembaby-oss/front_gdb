import { addToast, Skeleton } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import api from "../../../axios/Axios";
import type { UploadedFile } from "../../../types/UploadedFile";
import { SUPPORTED_FORMATS } from "../../../utils/data";

interface FilePanelProps {
  sessionId: string;
  onFileListUpdate: (files: UploadedFile[]) => void;
  collapsed: boolean;
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
}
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
  sessionId,
  onFileListUpdate,
  collapsed,
  setCollapsed,
}) => {
  const [downloadProgress, setDownloadProgress] = useState<
    Record<string, number | null>
  >({});

  const queryClient = useQueryClient()

  // React Query: fetch files
  const {
    data: files = [],
    isLoading,
    isFetching,
    error,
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

      // Extract filename from Content-Disposition header
      const contentDisposition = response.headers["content-disposition"];
      let downloadFilename = filename; // fallback to original filename

      if (contentDisposition) {
        // Handle both quoted and unquoted filenames
        const filenameMatch = contentDisposition.match(
          /filename[*]?=['"]?([^'";]+)['"]?/
        );
        if (filenameMatch) {
          downloadFilename = filenameMatch[1];
        }
      }

      anchor.download = downloadFilename; // Use server-provided name with correct extension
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

  const handleDelete = async (filename: string) => {
    try {
      await api.delete("/files", {
        params: { session_id: sessionId, filename },
      });

      // ✅ update cache directly instead of refetch
      queryClient.setQueryData<UploadedFile[]>(["files", sessionId], (old) => {
        if (!old) return [];
        const updated = old.filter((f) => f.name !== filename);
        onFileListUpdate(updated); // keep parent state updated too
        return updated;
      });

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

  if (collapsed) {
    return (
      <div className="absolute right-7 top-16 bottom-0 w-10 bg-transparent flex items-start justify-center z-30 pointer-events-none">
        <button
          onClick={() => setCollapsed(false)}
          className="cursor-pointer mt-4 w-10 h-10 bg-slate-600 border rounded-full shadow hover:bg-gray-100 flex items-center justify-center pointer-events-auto"
          title="Show Uploaded Files"
        >
          📁
        </button>
      </div>
    );
  }

  return (
    <div className="absolute right-0 top-0 bottom-0 w-72 bg-white border-l border-gray-200 shadow-md z-40 flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center p-4 border-b">
        <h2 className="text-lg font-semibold">📁 Data Catalog</h2>
        <button
          onClick={() => setCollapsed(true)}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
          title="Collapse"
        >
          ❌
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
            {files.map((file, index) => (
              <li
                key={index}
                className="flex flex-col bg-gray-50 p-2 rounded-md border border-gray-200"
              >
                <div className="flex justify-between items-center">
                  <span
                    className="text-blue-600 text-sm break-all cursor-pointer"
                    onClick={() => triggerDownload(file.name)}
                    title={`Download ${file.name}`}
                  >
                    {file.name.split("/").pop()}
                  </span>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <button
                      onClick={() => triggerDownload(file.name)}
                      title="Download"
                      className="cursor-pointer hover:text-gray-700"
                    >
                      ⬇
                    </button>
                    <button
                      onClick={() => handleDelete(file.name)}
                      title="Delete"
                      className="cursor-pointer hover:text-red-600"
                    >
                      ❌
                    </button>
                  </div>
                </div>
                {downloadProgress[file.name] !== null &&
                  downloadProgress[file.name] !== undefined && (
                    <div className="w-full bg-gray-200 h-2 rounded mt-2">
                      <div
                        className="bg-blue-500 h-2 rounded"
                        style={{ width: `${downloadProgress[file.name]}%` }}
                      ></div>
                    </div>
                  )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default FilePanel;
