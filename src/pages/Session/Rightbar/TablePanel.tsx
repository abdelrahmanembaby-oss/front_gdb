import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Pagination,
} from "@heroui/react";
import React, { useEffect, useState } from "react";
import api from "../../../axios/Axios";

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

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRows, setTotalRows] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);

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
                name.endsWith(".shp") ||
                name.endsWith(".gpkg") ||
                name.endsWith(".kml") ||
                name.endsWith(".xyz") ||
                name.endsWith(".parquet") ||
                name.endsWith(".nc") ||
                name.endsWith(".zarr")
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

  const fetchRows = async (file: TableFile, pageNumber = 1) => {
    setSelectedFile(file);
    setError(null);
    setRows(null);
    setIsModalOpen(true); // open modal immediately
    setLoading(true);

    try {
      const response = await api.get("/files/rows", {
        params: {
          session_id: sessionId,
          filename: file.fullPath,
          page: pageNumber,
          page_size: pageSize,
        },
      });

      const data = response.data;

      if (!Array.isArray(data.rows)) {
        setError("⚠️ No table data available.");
        setRows([]);
        setTotalRows(0);
      } else {
        setRows(data.rows);
        setTotalRows(data.total || data.rows.length);
        setPage(data.page);
      }
    } catch {
      setError("⚠️ Failed to load attribute table.");
      setRows([]);
      setTotalRows(0);
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => {
    setSelectedFile(null);
    setRows(null);
    setError(null);
    setPage(1);
    setTotalRows(0);
    setIsModalOpen(false);
    setLoading(false);
  };

  return (
    <>
      {/* Sidebar */}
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
                      onClick={() => fetchRows(file, 1)}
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

      {/* HeroUI Modal */}
      <Modal scrollBehavior="inside" isOpen={isModalOpen} onClose={closeModal}>
        <ModalContent className="max-w-5xl w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">
              Table View: {selectedFile?.displayName}
            </h3>
          </ModalHeader>
          <ModalBody>
            {loading && (
              <div className="flex flex-col justify-center items-center h-40 text-gray-500 space-y-2">
                <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                <p>Loading table rows...</p>
              </div>
            )}

            {!loading && error && (
              <p className="text-red-500 text-sm mb-2">{error}</p>
            )}

            {!loading && rows && rows.length > 0 && (
              <div className="border rounded overflow-x-auto max-h-[65vh] overflow-y-auto shadow-sm">
                <table className="min-w-max text-sm border-collapse w-full">
                  <thead className="bg-gray-200 sticky top-0">
                    <tr>
                      {Object.keys(rows[0] || {}).map((key) => (
                        <th
                          key={key}
                          className="border-b border-gray-300 px-4 py-2 text-left text-gray-700 font-medium text-sm"
                        >
                          {key}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr
                        key={i}
                        className={i % 2 === 0 ? "bg-white" : "bg-gray-50"}
                      >
                        {Object.entries(row).map(([key, val], j) => (
                          <td
                            key={j}
                            className="border-b border-gray-200 px-4 py-2 text-xs max-w-[300px] whitespace-pre-wrap break-words text-gray-800"
                          >
                            {key === "geometry"
                              ? typeof val === "string"
                                ? val.match(/^\s*(\w+)/)?.[1] ?? "Unknown"
                                : "Unknown"
                              : typeof val === "string" && val.length > 300
                                ? val.slice(0, 300) + "..."
                                : String(val)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ModalBody>
          <ModalFooter className="justify-center mt-4">
            {!loading && rows && rows.length > 0 && (
              <Pagination
                total={Math.ceil(totalRows / pageSize)}
                showControls
                page={page}
                isCompact
                onChange={(newPage) => fetchRows(selectedFile!, newPage)}
              />
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};

export default TablePanel;
