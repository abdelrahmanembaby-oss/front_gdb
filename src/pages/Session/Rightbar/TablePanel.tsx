import React, { useEffect, useState } from "react";
import api from "../../../api/Axios";

interface TableFile {
  fullPath: string;
  displayName: string;
}

interface TablePanelProps {
  sessionId: string;
}

const TablePanel: React.FC<TablePanelProps> = ({ sessionId }) => {
  const [showPanel, setShowPanel] = useState(true);
  const [tableFiles, setTableFiles] = useState<TableFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<TableFile | null>(null);
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!showPanel) return;

    const fetchFiles = async () => {
      try {
        const response = await api.get("/files", {
          params: { session_id: sessionId },
        });

        const data = response.data;

        if (Array.isArray(data.files)) {
          const filtered = data.files
            .map((f: any) => (typeof f === "string" ? f : f.name))
            .filter(
              (name: string) =>
                name.endsWith(".csv") ||
                name.endsWith(".geojson") ||
                name.endsWith(".shp")
            )
            .map((name: string) => ({
              fullPath: name,
              displayName: name.split("/").pop() || name,
            }));

          setTableFiles(filtered);
        } else {
          setTableFiles([]);
        }
      } catch {
        setTableFiles([]);
      }
    };

    fetchFiles();
  }, [sessionId, showPanel]);

  const handleFileClick = async (file: TableFile) => {
    setSelectedFile(file);
    setError(null);

    try {
      const response = await api.get("/files/rows", {
        params: {
          session_id: sessionId,
          filename: file.fullPath,
        },
      });

      const data = response.data;

      if (!Array.isArray(data.rows)) {
        setError("⚠️ No table data available.");
        setRows([]);
      } else {
        setRows(data.rows);
      }
    } catch {
      setError("⚠️ Failed to load attribute table.");
      setRows([]);
    }
  };

  return (
    <>
      {showPanel && (
        <div className="absolute right-0 top-0 bottom-0 w-72 bg-white border-l border-gray-200 shadow-md z-40 flex flex-col transition-all duration-300">
          <div className="flex justify-between items-center p-4 border-b">
            <h2 className="text-lg font-semibold">📋 Table Files</h2>
            <button
              onClick={() => setShowPanel(false)}
              className="text-gray-500 text-xl hover:text-gray-700"
              title="Collapse"
            >
              ❌
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {tableFiles.length === 0 ? (
              <p className="text-gray-400">No table files available.</p>
            ) : (
              <ul className="space-y-2">
                {tableFiles.map((file, index) => (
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
        </div>
      )}

      {selectedFile && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white max-w-5xl w-full p-6 rounded-md shadow-lg relative overflow-auto max-h-[85vh]">
            <button
              onClick={() => {
                setSelectedFile(null);
                setRows(null);
                setError(null);
              }}
              className="absolute top-2 right-2 text-gray-500 hover:text-black text-xl"
              title="Close"
            >
              ❌
            </button>
            <h3 className="text-md font-semibold mb-4">
              Table View: {selectedFile.displayName}
            </h3>

            {error && <p className="text-red-500 text-sm mb-2">{error}</p>}

            {rows && rows.length > 0 && (
              <div className="border rounded overflow-x-auto max-h-[65vh] overflow-y-auto">
                <table className="min-w-max text-sm border-collapse w-full">
                  <thead className="bg-gray-100">
                    <tr>
                      {Object.keys(rows[0] || {}).map((key) => (
                        <th key={key} className="border px-3 py-1 text-left">
                          {key}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={i}>
                        {Object.entries(row).map(([key, val], j) => {
                          if (key === "geometry") {
                            const geomTypeMatch =
                              typeof val === "string"
                                ? val.match(/^\s*(\w+)/)
                                : null;
                            const geomType = geomTypeMatch
                              ? geomTypeMatch[1]
                              : "Unknown";
                            return (
                              <td
                                key={j}
                                className="border px-3 py-1 text-xs max-w-[300px] whitespace-pre-wrap break-words"
                              >
                                {geomType}
                              </td>
                            );
                          }
                          return (
                            <td
                              key={j}
                              className="border px-3 py-1 text-xs max-w-[300px] whitespace-pre-wrap break-words"
                            >
                              {typeof val === "string" && val.length > 300
                                ? val.slice(0, 300) + "..."
                                : String(val)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default TablePanel;
