import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Pagination,
  Skeleton,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import api from "../../../axios/Axios";

interface TableFile {
  fullPath: string;
  displayName: string;
}

interface TablePanelProps {
  sessionId: string;
  isTablePanelVisible: boolean;
  setTablePanelVisible: React.Dispatch<React.SetStateAction<boolean>>;
}

const TablePanel: React.FC<TablePanelProps> = ({
  sessionId,
  isTablePanelVisible,
  setTablePanelVisible,
}) => {
  const [selectedFile, setSelectedFile] = useState<TableFile | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pageSize] = useState(10);
  const [page, setPage] = useState(1);

  // --- Query: Table files ---
  const {
    data: tableFiles = [],
    isLoading: isLoadingFiles,
    isError: isErrorFiles,
  } = useQuery<TableFile[]>({
    queryKey: ["tableFiles", sessionId],
    queryFn: async () => {
      const { data } = await api.get("/files", {
        params: { session_id: sessionId },
      });
      if (!Array.isArray(data.files)) return [];

      return data.files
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
    },
    enabled: !!isTablePanelVisible && !!sessionId,
  });

  // --- Query: Table rows ---
  const {
    data: rowsData,
    isLoading: isLoadingRows,
    isError: isErrorRows,
    error: rowsError,
  } = useQuery<{
    rows: any[];
    page: number;
    total: number;
  }>({
    queryKey: ["tableRows", sessionId, selectedFile?.fullPath, page, pageSize],
    queryFn: async () => {
      if (!selectedFile) return { rows: [], page: 1, total: 0 };

      const { data } = await api.get("/files/rows", {
        params: {
          session_id: sessionId,
          filename: selectedFile.fullPath,
          page,
          page_size: pageSize,
        },
      });

      return {
        rows: Array.isArray(data.rows) ? data.rows : [],
        page: data.page ?? 1,
        total: data.total ?? 0,
      };
    },
    enabled: !!selectedFile && !!isModalOpen,
  });

  const openFile = (file: TableFile) => {
    setSelectedFile(file);
    setPage(1);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setSelectedFile(null);
    setIsModalOpen(false);
  };

  return (
    <>
      {/* Sidebar */}
      {isTablePanelVisible && (
        <div className="absolute right-0 top-0 bottom-0 w-72 bg-white border-l border-gray-200 shadow-md z-40 flex flex-col transition-all duration-300">
          <div className="flex justify-between items-center p-4 border-b">
            <h2 className="text-lg font-semibold">📋 Table Files</h2>
            <button
              onClick={() => setTablePanelVisible(false)}
              className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
              title="Collapse"
            >
              ❌
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {isLoadingFiles ? (
              <ul className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <li key={i} className="flex flex-col space-y-2">
                    <Skeleton className="h-5 w-48 rounded-md bg-default-300" />
                    <Skeleton className="h-3 w-full rounded-md bg-default-200" />
                  </li>
                ))}
              </ul>
            ) : isErrorFiles ? (
              <p className="text-red-500 text-sm">⚠️ Failed to load files.</p>
            ) : tableFiles.length === 0 ? (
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
                      onClick={() => openFile(file)}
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

      {/* Modal */}
      <Modal scrollBehavior="inside" isOpen={isModalOpen} onClose={closeModal}>
        <ModalContent className="max-w-5xl w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">
              Table View: {selectedFile?.displayName}
            </h3>
          </ModalHeader>
          <ModalBody>
            {isLoadingRows ? (
              <div className="space-y-3">
                <Skeleton className="h-6 w-2/3 rounded-md bg-default-300" />
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex space-x-2">
                    <Skeleton className="h-4 w-1/4 rounded-md bg-default-200" />
                    <Skeleton className="h-4 w-1/2 rounded-md bg-default-200" />
                    <Skeleton className="h-4 w-1/6 rounded-md bg-default-200" />
                  </div>
                ))}
              </div>
            ) : isErrorRows ? (
              <p className="text-red-500 text-sm">
                ⚠️ Failed to load rows:{" "}
                {rowsError instanceof Error ? rowsError.message : "Unknown"}
              </p>
            ) : rowsData && rowsData.rows.length > 0 ? (
              <div className="border rounded overflow-x-auto max-h-[65vh] overflow-y-auto shadow-sm">
                <table className="min-w-max text-sm border-collapse w-full">
                  <thead className="bg-gray-200 sticky top-0">
                    <tr>
                      {Object.keys(rowsData.rows[0]).map((key) => (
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
                    {rowsData.rows.map((row, i) => (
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
            ) : (
              <p className="text-gray-500 text-sm">
                ⚠️ No table data available.
              </p>
            )}
          </ModalBody>
          <ModalFooter className="justify-center mt-4">
            {rowsData && rowsData.rows.length > 0 && (
              <Pagination
                total={Math.ceil(rowsData.total / pageSize)}
                showControls
                page={page}
                isCompact
                onChange={(newPage) => setPage(newPage)}
              />
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};

export default TablePanel;
