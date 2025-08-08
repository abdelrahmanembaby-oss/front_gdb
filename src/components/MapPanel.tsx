import React, { useEffect, useState } from 'react';
import { API_ENDPOINTS } from '../config/apiConfig';

interface MapFile {
  fullPath: string;
  displayName: string;
}

interface MapPanelProps {
  sessionId: string;
}

const MapPanel: React.FC<MapPanelProps> = ({ sessionId }) => {
  const [showPanel, setShowPanel] = useState(true);
  const [mapFiles, setMapFiles] = useState<MapFile[]>([]);
  const [htmlFiles, setHtmlFiles] = useState<MapFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<MapFile | null>(null);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

  useEffect(() => {
    if (!showPanel) return;

    fetch(`${API_ENDPOINTS.LIST_FILES}?session_id=${sessionId}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data.files)) {
          const rawNames: string[] = data.files.map((f: any) =>
            typeof f === 'string' ? f : f.name
          );

          const geoFiles: MapFile[] = rawNames
            .filter((name: string) =>
              name.toLowerCase().endsWith('.geojson') || name.toLowerCase().endsWith('.shp')
            )
            .map((name: string) => ({
              fullPath: name,
              displayName: name.split('/').pop() || name,
            }));

          const htmlMapFiles: MapFile[] = rawNames
            .filter((name: string) => name.toLowerCase().endsWith('.html'))
            .map((name: string) => ({
              fullPath: name,
              displayName:
                name.split('/').pop()?.replace('.html', '').replace(/_/g, ' ') || name,
            }));

          setMapFiles(geoFiles);
          setHtmlFiles(htmlMapFiles);
        } else {
          setMapFiles([]);
          setHtmlFiles([]);
        }
      })
      .catch(() => {
        setMapFiles([]);
        setHtmlFiles([]);
      });
  }, [sessionId, showPanel]);

  const handleFileClick = (file: MapFile) => {
    setSelectedFile(file);
    fetch(
      `${API_BASE_URL}/maps/rendered/?session_id=${sessionId}&filename=${encodeURIComponent(
        file.fullPath
      )}`
    )
      .then(res => res.json())
      .then(data => setHtmlContent(data.html || '<p>No map found.</p>'))
      .catch(() => setHtmlContent('<p>⚠️ Failed to load map view.</p>'));
  };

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
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Uploaded Spatial Files</h3>
              {mapFiles.length === 0 ? (
                <p className="text-gray-400 text-sm">No files found.</p>
              ) : (
                <ul className="space-y-2">
                  {mapFiles.map((file, index) => (
                    <li
                      key={index}
                      className="flex justify-between items-center bg-gray-50 p-2 rounded-md border border-gray-200 hover:bg-gray-100"
                    >
                      <button
                        className="text-blue-600 text-sm break-all hover:underline"
                        onClick={() => handleFileClick(file)}
                      >
                        {file.displayName}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Temporary files</h3>
              {htmlFiles.length === 0 ? (
                <p className="text-gray-400 text-sm">No temporary files generated yet.</p>
              ) : (
                <ul className="space-y-2">
                  {htmlFiles.map((file, index) => (
                    <li
                      key={`html-${index}`}
                      className="flex justify-between items-center bg-gray-50 p-2 rounded-md border border-gray-200 hover:bg-gray-100"
                    >
                      <button
                        className="text-gray-800 text-sm break-all hover:underline"
                        onClick={() => handleFileClick(file)}
                      >
                        {file.displayName}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedFile && htmlContent && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white max-w-4xl w-full p-6 rounded-md shadow-lg relative">
            <button
              onClick={() => {
                setSelectedFile(null);
                setHtmlContent(null);
              }}
              className="absolute top-2 right-2 text-gray-500 hover:text-black text-xl"
              title="Close"
            >
              ❌
            </button>
            <h3 className="text-md font-semibold mb-4">
              Map View: {selectedFile.displayName}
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
