import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { UploadedFile } from '../App';
import { API_ENDPOINTS } from '../config/apiConfig';

interface FilePanelProps {
  sessionId: string;
  refreshTrigger: number;
  onFileListUpdate: (files: UploadedFile[]) => void;
  collapsed: boolean;
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string;

const triggerDownload = (sessionId: string, filename: string) => {
  const url = `${API_BASE_URL}/download/?session_id=${encodeURIComponent(
    sessionId
  )}&filename=${encodeURIComponent(filename)}`;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
};

const PRIMARY_EXT_PRIORITY = [
  '.shp',
  '.geojson',
  '.tif',
  '.kml',
  '.gpkg',
  '.nc',
  '.zarr',
  '.parquet',
  '.csv',
  '.xyz',
];

const groupPrimaryFiles = (fileList: UploadedFile[]): UploadedFile[] => {
  const grouped: Record<string, UploadedFile[]> = {};

  fileList.forEach(file => {
    const parts = file.name.split('.');
    if (parts.length < 2) return;

    const base = parts.slice(0, -1).join('.');
    if (!grouped[base]) grouped[base] = [];

    grouped[base].push(file);
  });

  const result: UploadedFile[] = [];

  for (const base in grouped) {
    const candidates = grouped[base];
    const primary = PRIMARY_EXT_PRIORITY
      .map(ext => candidates.find(f => f.name.endsWith(ext)))
      .find(f => f !== undefined);
    result.push(primary || candidates[0]);
  }

  return result;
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
  const previousFilesRef = useRef<Map<string, string>>(new Map());

  const fetchFiles = useCallback(async () => {
    if (!sessionId) return;
    try {
      setLoading(true);
      const response = await fetch(
        `${API_ENDPOINTS.LIST_FILES}?session_id=${sessionId}`,
        { method: 'GET' }
      );

      if (!response.ok) {
        console.error('Error fetching files:', response.status);
        setLoading(false);
        return;
      }

      const data = await response.json();
      if (Array.isArray(data.files)) {
        const prevMap = previousFilesRef.current;
        const updatedNow: UploadedFile[] = [];
        const unchanged: UploadedFile[] = [];

        for (const file of data.files) {
          const fileHash = JSON.stringify(file);
          const prevHash = prevMap.get(file.name);
          if (!prevHash || prevHash !== fileHash) {
            updatedNow.push(file);
          } else {
            unchanged.push(file);
          }
          prevMap.set(file.name, fileHash);
        }

        const finalSorted = [...updatedNow, ...unchanged];
        const grouped = groupPrimaryFiles(finalSorted);

        setFiles(grouped);
        onFileListUpdate(grouped);
      }
    } catch (error) {
      console.error('Error fetching files:', error);
    } finally {
      setLoading(false);
    }
  }, [sessionId, onFileListUpdate]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles, refreshTrigger]);

  const handleDelete = async (filename: string) => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/delete-file/?session_id=${encodeURIComponent(
          sessionId
        )}&filename=${encodeURIComponent(filename)}`,
        {
          method: 'DELETE',
        }
      );

      if (res.ok) {
        const updatedFiles = files.filter(file => file.name !== filename);
        setFiles(updatedFiles);
        onFileListUpdate(updatedFiles);
        previousFilesRef.current.delete(filename);
      } else {
        console.error('Failed to delete file');
      }
    } catch (error) {
      console.error('Error deleting file:', error);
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
        <h2 className="text-lg font-semibold">📁 Uploaded Files</h2>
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
                className="flex justify-between items-center bg-gray-50 p-2 rounded-md border border-gray-200 hover:bg-gray-100"
              >
                <span
                  className="text-blue-600 text-sm break-all cursor-pointer"
                  onClick={() => triggerDownload(sessionId, file.name)}
                  title={`Download ${file.name}`}
                >
                  {file.name}
                </span>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <button
                    onClick={() => triggerDownload(sessionId, file.name)}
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
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default FilePanel;
