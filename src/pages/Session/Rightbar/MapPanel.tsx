import React, { useEffect, useMemo, useState } from "react";
import api from "../../../axios/Axios";
import HtmlMapPopup from "../../../components/HtmlMapPopup";

interface MapFile {
  fullPath: string;
  displayName: string;
  modified?: string;
}

interface MapPanelProps {
  sessionId: string;
}

type FilesPayloadItem =
  | string
  | { name: string; modified?: string; [k: string]: any };
type FilesApiShape = { files: FilesPayloadItem[] } | FilesPayloadItem[];

const MapPanel: React.FC<MapPanelProps> = ({ sessionId }) => {
  const [showPanel, setShowPanel] = useState(true);
  const [mapFiles, setMapFiles] = useState<MapFile[]>([]);
  const [tempFiles, setTempFiles] = useState<MapFile[]>([]);
  const [errorTemp, setErrorTemp] = useState<string | null>(null);
  const [selectedHtmlFile, setSelectedHtmlFile] = useState<MapFile | null>(
    null
  );
  const [selectedSpatialFile, setSelectedSpatialFile] =
    useState<MapFile | null>(null);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);

  const API_BASE_URL =
    (api as any)?.defaults?.baseURL ||
    (import.meta as any).env?.VITE_API_BASE_URL ||
    "";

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

  useEffect(() => {
    if (!showPanel || !sessionId) return;

    const fetchMapFiles = async () => {
      try {
        const { data } = await api.get("/files", {
          params: { session_id: sessionId },
        });
        const files = toArray(data)
          .map(toName)
          .filter((n): n is string => !!n)
          .filter(
            (n) =>
              n.toLowerCase().endsWith(".geojson") ||
              n.toLowerCase().endsWith(".shp") ||
              n.toLowerCase().endsWith(".gpkg") ||
              n.toLowerCase().endsWith(".zarr") ||
              n.toLowerCase().endsWith(".gpkg") ||
              n.toLowerCase().endsWith(".xyz") ||
              n.toLowerCase().endsWith(".nc") ||
              n.toLowerCase().endsWith(".tif")
          )
          .map(
            (name): MapFile => ({
              fullPath: name,
              displayName: name.split("/").pop() || name,
            })
          );
        setMapFiles(files);
      } catch {
        setMapFiles([]);
      }
    };

    fetchMapFiles();
  }, [showPanel, sessionId]);

  useEffect(() => {
    if (!showPanel || !sessionId) return;

    const fetchTempFiles = async () => {
      try {
        const { data } = await api.get("/visualizations/files", {
          params: { session_id: sessionId },
        });

        const files = toArray(data)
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

        setTempFiles(files);
        setErrorTemp(null);
      } catch (e) {
        setTempFiles([]);
        setErrorTemp(
          `Failed to load temporary files: ${
            e instanceof Error ? e.message : "Unknown error"
          }`
        );
      }
    };

    fetchTempFiles();
  }, [showPanel, sessionId]);

  const openSpatial = async (file: MapFile) => {
    setSelectedSpatialFile(file);
    setHtmlContent(null);

    try {
      const { data } = await api.get("/visualizations/rendered", {
        params: {
          session_id: sessionId,
          filename: file.fullPath,
        },
      });
      setHtmlContent(data?.html || "<p>No map found.</p>");
    } catch {
      setHtmlContent("<p>⚠️ Failed to load map view.</p>");
    }
  };

  const openTempFile = (file: MapFile) => {
    if (file.fullPath.toLowerCase().endsWith(".html")) {
      setSelectedHtmlFile(file);
      return;
    }
    if (!API_BASE_URL) return;
    const url = `${API_BASE_URL}/download/?session_id=${encodeURIComponent(
      sessionId
    )}&filename=${encodeURIComponent(file.fullPath)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const liClass =
    "flex justify-between items-center bg-gray-50 p-2 rounded-md border border-gray-200 hover:bg-gray-100";
  const linkClass = "text-blue-600 text-sm break-all hover:underline text-left";

  const hasAnything = useMemo(
    () => mapFiles.length > 0 || tempFiles.length > 0,
    [mapFiles.length, tempFiles.length]
  );

  return (
    <>
      {showPanel && (
        <div className="absolute right-0 top-0 bottom-0 w-72 bg-white border-l border-gray-200 shadow-md z-40 flex flex-col transition-all duration-300">
          <div className="flex justify-between items-center p-4 border-b">
            <h2 className="text-lg font-semibold">🗺️ Map Files</h2>
            <button
              onClick={() => setShowPanel(false)}
              className="text-gray-500 text-xl hover:text-gray-700"
              title="Collapse"
            >
              ❌
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">
                Uploaded Spatial Files
              </h3>
              {mapFiles.length === 0 ? (
                <p className="text-gray-400 text-sm">No files found.</p>
              ) : (
                <ul className="space-y-2">
                  {mapFiles.map((file, index) => (
                    <li key={`uploaded-${index}`} className={liClass}>
                      <button
                        className={linkClass}
                        onClick={() => openSpatial(file)}
                      >
                        {file.displayName}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">
                Temporary Files
              </h3>
              {errorTemp && (
                <p className="text-xs text-red-500 mb-2">{errorTemp}</p>
              )}
              {tempFiles.length === 0 ? (
                <p className="text-gray-400 text-sm">No files</p>
              ) : (
                <ul className="space-y-2">
                  {tempFiles.map((file, index) => (
                    <li key={`temp-${index}`} className={liClass}>
                      <button
                        className={linkClass}
                        onClick={() => openTempFile(file)}
                        title={
                          file.modified
                            ? `Last modified: ${file.modified}`
                            : file.displayName
                        }
                      >
                        {file.displayName}
                      </button>
                      {file.modified && (
                        <span className="text-[10px] text-gray-500 ml-2 whitespace-nowrap">
                          {new Date(file.modified).toLocaleString()}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {!hasAnything && <p className="text-sm text-gray-400"></p>}
          </div>
        </div>
      )}

      {selectedHtmlFile && (
        <HtmlMapPopup
          sessionId={sessionId}
          filename={selectedHtmlFile.fullPath}
          onClose={() => setSelectedHtmlFile(null)}
        />
      )}

      {selectedSpatialFile && htmlContent && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white max-w-4xl w-full p-6 rounded-md shadow-lg relative">
            <button
              onClick={() => {
                setSelectedSpatialFile(null);
                setHtmlContent(null);
              }}
              className="absolute top-2 right-2 text-gray-500 hover:text-black text-xl"
              title="Close"
            >
              ❌
            </button>
            <h3 className="text-md font-semibold mb-4">
              Map View: {selectedSpatialFile.displayName}
            </h3>
            <div
              className="border rounded p-4 overflow-x-auto max-h-[70vh] overflow-y-auto"
              dangerouslySetInnerHTML={{ __html: htmlContent }}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default MapPanel;
