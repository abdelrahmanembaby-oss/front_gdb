import { addToast } from "@heroui/react";
import React, { useCallback, useEffect, useState } from "react";
import api from "../../../axios/Axios";
import type { UploadedFile } from "../../../types/UploadedFile";
import { SUPPORTED_FORMATS } from "../../../utils/data";

interface FilePanelProps {
  sessionId: string;
  refreshTrigger: number;
  onFileListUpdate: (files: UploadedFile[]) => void;
  collapsed: boolean;
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
}

const getFamily = (ext: string): string | undefined => {
  return Object.entries(SUPPORTED_FORMATS).find(
    ([_, info]) =>
      ext === info.primaryExt ||
      info.required.includes(ext) ||
      info.optional.includes(ext)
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
  refreshTrigger,
  onFileListUpdate,
  collapsed,
  setCollapsed,
}) => {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadProgress, setDownloadProgress] = useState<
    Record<string, number | null>
  >({});

  const fetchFiles = useCallback(async () => {
    if (!sessionId) return;
    try {
      setLoading(true);
      const response = await api.get("/files", {
        params: { session_id: sessionId },
      });
      const data = response.data;

      if (Array.isArray(data.files)) {
        const grouped = groupPrimaryFiles(data.files);
        setFiles(grouped);
        onFileListUpdate(grouped);
      }
    } catch (error) {
      console.error("Error fetching files:", error);
    } finally {
      setLoading(false);
    }
  }, [sessionId, onFileListUpdate]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles, refreshTrigger]);

  useEffect(() => {
    if (!collapsed) fetchFiles();
  }, [collapsed, fetchFiles]);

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
      anchor.download = filename;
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
      const updatedFiles = files.filter((file) => file.name !== filename);
      setFiles(updatedFiles);
      addToast({ title: "File Deleted", color: "success" });
      onFileListUpdate(updatedFiles);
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
      <div className="absolute right-4 top-16 bottom-0 w-10 bg-transparent flex items-start justify-center z-30 pointer-events-none">
        <button
          onClick={() => setCollapsed(false)}
          className="mt-4 w-10 h-10 bg-slate-600 border rounded-full shadow hover:bg-gray-100 flex items-center justify-center pointer-events-auto"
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
          className="text-gray-500 text-xl hover:text-gray-700"
          title="Collapse"
        >
          ❌
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <p className="text-gray-500">Loading...</p>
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
                      className="hover:text-gray-700"
                    >
                      ⬇
                    </button>
                    <button
                      onClick={() => handleDelete(file.name)}
                      title="Delete"
                      className="hover:text-red-600"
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
