import {
  Pagination,
  Skeleton,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import React, { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import api from "@/axios/Axios";
import { getBasename } from "@/utils/files";
import { TABLE_HIDDEN_COLUMNS } from "@/utils/data";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedFeatures, selectActiveTableFile } from "@/redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { LayerType } from "@/constants/layerTypes";

const TableDrawer: React.FC = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const file = useSelector(selectActiveTableFile);
  const { zoomToLayer } = useZoomToLayer();

  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Reset page when file changes
  useEffect(() => {
    setPage(1);
  }, [file?.asset_id]);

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

      const { data } = await api.get("/files/rows", {
        params: {
          session_id: sessionId,
          asset_id: file.asset_id,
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
    enabled: !!file && !!sessionId,
  });

  const handleHighlight = async (row: any) => {
    if (!file || !sessionId) return;
    const fidField = file.metadata?.join_field || "griidai_fid";
    const fidValue = row?.[fidField] ?? row?.griidai_fid;
    if (fidValue === undefined || fidValue === null || fidValue === "") return;

    zoomToLayer({ layerType: LayerType.VECTOR, assetId: file.asset_id, name: file.name, metadata: file.metadata });

    try {
      const { data } = await api.get("/files/feature", {
        params: {
          session_id: sessionId,
          asset_id: file.asset_id,
          fid: String(fidValue),
        },
      });
      console.debug("[TableDrawer] Highlight feature response", {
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
    <div className="h-full w-full bg-white flex flex-col overflow-hidden relative">
      {/* 🚀 Sleek Status Bar */}
      <div className="flex-shrink-0 h-9 flex items-center px-4 bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
        <span className="opacity-70 mr-2">Viewing Asset:</span>
        <span className="text-slate-800">{file?.name ? getBasename(file.name) : "None"}</span>
      </div>
      
      <div className="flex-1 overflow-auto custom-scrollbar">
        {isLoading ? (
          <div className="p-6 space-y-4">
            <div className="space-y-3">
              <Skeleton className="h-6 w-1/3 rounded-md bg-slate-100" />
              {[...Array(8)].map((_, i) => (
                <div key={i} className="flex space-x-2">
                  <Skeleton className="h-4 w-1/4 rounded-md bg-slate-50" />
                  <Skeleton className="h-4 w-1/2 rounded-md bg-slate-50" />
                  <Skeleton className="h-4 w-1/6 rounded-md bg-slate-50" />
                </div>
              ))}
            </div>
          </div>
        ) : isError ? (
          <div className="p-10 text-center text-red-500 text-sm flex flex-col items-center justify-center h-full">
            <span className="font-bold">⚠️ Data unavailable</span>
            <span className="text-xs text-red-400 mt-1 opacity-80">{error instanceof Error ? error.message : "Unknown Error"}</span>
          </div>
        ) : rowsData && rowsData.rows.length > 0 ? (
          <Table
            aria-label="Table view rows"
            isStriped
            selectionMode="single"
            onRowAction={(key) => {
              const row = rowsData.rows[Number(key)];
              if (row) handleHighlight(row);
            }}
            className="min-w-max text-xs w-full"
            classNames={{
              base: "max-h-full",
              wrapper: "rounded-none shadow-none p-0 bg-transparent", // Keep it flush but keep the logic
              th: "sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 font-bold text-slate-600 h-10 px-4 uppercase text-[10px]",
              td: "py-2.5 px-4 text-slate-600 cursor-pointer border-b border-slate-100/30",
              tr: "hover:bg-blue-50/40 transition-colors",
            }}
          >
            <TableHeader>
              {Object.keys(rowsData.rows[0])
                .filter((key) => !TABLE_HIDDEN_COLUMNS.includes(key))
                .map((key) => (
                  <TableColumn key={key}>{key}</TableColumn>
                ))}
            </TableHeader>
            <TableBody>
              {rowsData.rows.map((row, i) => (
                <TableRow key={i}>
                  {Object.entries(row)
                    .filter(([key]) => !TABLE_HIDDEN_COLUMNS.includes(key))
                    .map(([key, val], j) => (
                      <TableCell key={j}>
                        {val === null || val === undefined || val === ""
                          ? "-"
                          : key === "geometry"
                            ? typeof val === "string"
                              ? val.match(/^\s*(\w+)/)?.[1] ?? "-"
                              : "-"
                            : typeof val === "string" && val.length > 300
                              ? val.slice(0, 300) + "..."
                              : String(val)}
                      </TableCell>
                    ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="p-10 text-center text-slate-400 text-sm flex items-center justify-center h-full italic">
            No rows found for this dataset.
          </div>
        )}
      </div>

      {/* 🚀 Flush Footer / Pagination */}
      <div className="flex-shrink-0 flex justify-center py-2 bg-slate-50/50 border-t border-slate-100 h-12 items-center">
        {rowsData && rowsData.rows.length > 0 && (
          <Pagination
            total={Math.ceil(rowsData.total / pageSize)}
            showControls
            page={page}
            isCompact
            size="sm"
            color="primary"
            classNames={{
              wrapper: "shadow-none",
              item: "bg-transparent border-none text-slate-500",
              active: "bg-blue-600 text-white font-bold",
            }}
            onChange={(newPage) => setPage(newPage)}
          />
        )}
      </div>
    </div>
  );
};

export default TableDrawer;
