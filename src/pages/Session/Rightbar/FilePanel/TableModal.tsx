import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Pagination,
  Skeleton,
  Button,
  Tooltip,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import type { SessionFile } from "../../../../types/session.types";
import { getBasename } from "../../../../utils/files";
import { parseGdbLayerName } from "../../../../utils/gdb";
import { TABLE_HIDDEN_COLUMNS } from "../../../../utils/data";
import { useDispatch } from "react-redux";
import { setSelectedFeatures } from "@/redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { LayerType } from "@/constants/layerTypes";
import { IoLocateOutline } from "react-icons/io5";

interface TableModalProps {
  file: SessionFile | null;
  isOpen: boolean;
  onClose: () => void;
}

const TableModal: React.FC<TableModalProps> = ({ file, isOpen, onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const { zoomToLayer } = useZoomToLayer();

  const [page, setPage] = useState(1);
  const pageSize = 10;

  const {
    data: rowsData,
    isLoading,
    isError,
    error,
  } = useQuery<{
    rows: any[];
    page: number;
    total: number;
  }>({
    queryKey: ["tableRows", sessionId, file?.asset_id, page, pageSize],
    queryFn: async () => {
      if (!file) return { rows: [], page: 1, total: 0 };

      const gdbInfo = parseGdbLayerName(file.name);
      const { data } = await api.get("/files/rows", {
        params: {
          session_id: sessionId,
          asset_id: file.asset_id,
          layer: gdbInfo?.layer,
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
    enabled: !!file && isOpen,
  });

  const handleClose = () => {
    setPage(1);
    onClose();
  };

  const handleHighlight = async (row: any) => {
    if (!file || !sessionId) return;
    const fidField = file.metadata?.join_field || "griidai_fid";
    const fidValue = row?.[fidField] ?? row?.griidai_fid;
    if (fidValue === undefined || fidValue === null || fidValue === "") return;

    const gdbInfo = parseGdbLayerName(file.name);
    zoomToLayer({ layerType: LayerType.VECTOR, assetId: file.asset_id, name: file.name, metadata: file.metadata });

    try {
      const { data } = await api.get("/files/feature", {
        params: {
          session_id: sessionId,
          asset_id: file.asset_id,
          fid: String(fidValue),
          layer: gdbInfo?.layer,
        },
      });
      console.debug("[TableModal] Highlight feature response", {
        assetId: file.asset_id,
        fid: String(fidValue),
        geometryType: data?.geometry?.type,
      });

      dispatch(setSelectedFeatures({
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          geometry: data.geometry,
          properties: row,
        }],
      }));
    } catch (err) {
      console.error("Failed to highlight feature", err);
    }
  };

  return (
    <Modal scrollBehavior="inside" isOpen={isOpen} onClose={handleClose}>
      <ModalContent className="max-w-5xl w-full p-3">
        <ModalHeader>
          <h3 className="text-md font-semibold">
            Table View:{" "}
            {file?.name ? parseGdbLayerName(file.name)?.layer ?? getBasename(file.name) : ""}
          </h3>
        </ModalHeader>
        <ModalBody>
          {isLoading ? (
            <div className="space-y-4">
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
              <p className="text-base font-semibold text-default-700 animate-pulse text-center bg-default-50 py-2 rounded-lg border border-default-100 shadow-sm">
                Fetching data, this may take a moment...
              </p>
            </div>
          ) : isError ? (
            <p className="text-red-500 text-sm">
              ⚠️ Failed to load rows:{" "}
              {error instanceof Error ? error.message : "Unknown"}
            </p>
          ) : rowsData && rowsData.rows.length > 0 ? (
            <div className="border rounded overflow-x-auto max-h-[65vh] overflow-y-auto shadow-sm">
              <table className="min-w-max text-sm border-collapse w-full">
                <thead className="bg-gray-100/80 sticky top-0 backdrop-blur-sm z-10">
                  <tr>
                    {/* <th className="border-b border-gray-200 px-4 py-3 text-center text-gray-500 font-bold text-[10px] uppercase tracking-wider w-16">
                      Actions
                    </th> */}
                    {Object.keys(rowsData.rows[0]).filter((key) => !TABLE_HIDDEN_COLUMNS.includes(key)).map((key) => (
                      <th
                        key={key}
                        className="border-b border-gray-200 px-4 py-3 text-left text-gray-600 font-bold text-[10px] uppercase tracking-wider"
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
                      className={`group transition-colors ${i % 2 === 0 ? "bg-white" : "bg-gray-50/50"} hover:bg-[#2C798C]/5`}
                    >
                      {/* <td className="border-b border-gray-100 px-4 py-2 text-center">
                        <Tooltip content="Highlight on Map" placement="right" closeDelay={0}>
                          <Button
                            isIconOnly
                            size="sm"
                            variant="flat"
                            color="primary"
                            radius="lg"
                            className="bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all shadow-sm h-7 w-7 min-w-7"
                            onPress={() => handleHighlight(row)}
                            isDisabled={(row?.[file?.metadata?.join_field || "griidai_fid"] ?? row?.griidai_fid) === undefined}
                          >
                            <IoLocateOutline size={14} />
                          </Button>
                        </Tooltip>
                      </td> */}
                      {Object.entries(row).filter(([key]) => !TABLE_HIDDEN_COLUMNS.includes(key)).map(([key, val], j) => (
                        <td
                          key={j}
                          className="border-b border-gray-200 px-4 py-2 text-xs max-w-[300px] whitespace-pre-wrap break-words text-gray-800"
                        >
                          {val === null || val === undefined || val === ""
                            ? "-"
                            : key === "geometry"
                              ? typeof val === "string"
                                ? val.match(/^\s*(\w+)/)?.[1] ?? "-"
                                : "-"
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
            <p className="text-gray-500 text-sm">⚠️ No table data available.</p>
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
  );
};

export default TableModal;
