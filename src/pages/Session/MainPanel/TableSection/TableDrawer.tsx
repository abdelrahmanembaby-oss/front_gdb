import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Skeleton,
  Pagination,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
} from "@heroui/react";
import api from "@/axios/Axios";
import { getBasename } from "@/utils/files";
import { TABLE_HIDDEN_COLUMNS } from "@/utils/data";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedFeatures, selectActiveTableFile } from "@/redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { LayerType } from "@/constants/layerTypes";

interface TableDrawerProps {}

const PAGE_SIZE = 10;

const formatCellValue = (value: unknown, key: string) => {
  if (value === null || value === undefined || value === "") return "-";

  if (key === "geometry") {
    if (typeof value === "string") return value.match(/^\s*(\w+)/)?.[1] ?? "-";
    return "-";
  }

  if (typeof value === "string" && value.length > 100) {
    return `${value.slice(0, 100)}...`;
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "[object]";
    }
  }

  return String(value);
};

const getGeometryBounds = (geometry: GeoJSON.Geometry | null | undefined): [number, number, number, number] | null => {
  if (!geometry) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const visit = (coords: any): void => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const [x, y] = coords as [number, number];
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      return;
    }
    coords.forEach(visit);
  };

  const visitGeometry = (geom: GeoJSON.Geometry): void => {
    if (geom.type === "GeometryCollection") {
      geom.geometries.forEach(visitGeometry);
      return;
    }
    visit(geom.coordinates);
  };

  visitGeometry(geometry);

  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null;

  if (minX === maxX && minY === maxY) {
    const pad = 0.0025;
    return [minX - pad, minY - pad, maxX + pad, maxY + pad];
  }

  return [minX, minY, maxX, maxY];
};

const TableDrawer: React.FC<TableDrawerProps> = React.memo(() => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const file = useSelector(selectActiveTableFile);
  const { zoomToLayer } = useZoomToLayer();

  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [file?.asset_id]);

  const {
    data: rowsData,
    isLoading,
    isError,
  } = useQuery<{
    rows: Record<string, unknown>[];
    page: number;
    total: number;
  }>({
    queryKey: ["tableRows", sessionId, file?.asset_id, page, PAGE_SIZE],
    queryFn: async () => {
      if (!file) return { rows: [], page: 1, total: 0 };
      const { data } = await api.get("/files/rows", {
        params: { session_id: sessionId, asset_id: file.asset_id, page, page_size: PAGE_SIZE },
      });
      return {
        rows: Array.isArray(data.rows) ? data.rows : [],
        page: data.page ?? 1,
        total: data.total ?? 0,
      };
    },
    enabled: !!file && !!sessionId,
    staleTime: 60000,
    gcTime: 5 * 60000,
    placeholderData: (previousData) => previousData,
  });

  const handleHighlight = useCallback(async (row: Record<string, unknown>) => {
    if (!file || !sessionId) return;
    const fidField = file.metadata?.join_field || "griidai_fid";
    const fidValue = row?.[fidField] ?? row?.griidai_fid;
    if (fidValue === undefined || fidValue === null || fidValue === "") return;

    try {
      const { data } = await api.get("/files/feature", {
        params: { session_id: sessionId, asset_id: file.asset_id, fid: String(fidValue) },
      });

      const featureBounds = getGeometryBounds(data.geometry);

      dispatch(setSelectedFeatures({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry: data.geometry, properties: row }],
      }));

      zoomToLayer({
        layerType: LayerType.VECTOR,
        assetId: file.asset_id,
        name: file.name,
        metadata: file.metadata,
        bounds: featureBounds,
      });
    } catch (err) {
      console.error("Failed to highlight feature", err);
    }
  }, [file, sessionId, dispatch, zoomToLayer]);

  const columns = useMemo(() => {
    const firstRow = rowsData?.rows?.[0];
    if (!firstRow) return [];
    return Object.keys(firstRow).filter((key) => !TABLE_HIDDEN_COLUMNS.includes(key));
  }, [rowsData?.rows?.[0]]);

  const rows = rowsData?.rows ?? [];
  const pageCount = rowsData ? Math.max(1, Math.ceil(rowsData.total / PAGE_SIZE)) : 1;

  return (
    <div className="h-full w-full bg-white flex flex-col overflow-hidden relative">
      <div className="flex-shrink-0 h-9 flex items-center px-4 bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
        <span className="opacity-70 mr-2">Viewing Asset:</span>
        <span className="text-slate-800">{file?.name ? getBasename(file.name) : "None"}</span>
      </div>

      <div
        className="table-content flex-1 overflow-auto custom-scrollbar relative transition-opacity"
        style={{ contentVisibility: "auto", containIntrinsicSize: "480px" }}
      >
        {isLoading ? (
          <div className="p-6 space-y-4"><Skeleton className="h-6 w-1/3 rounded-md bg-slate-100" /></div>
        ) : isError ? (
          <div className="p-10 text-center text-red-500">⚠️ Data unavailable</div>
        ) : rows.length > 0 ? (
          <div className="min-w-0">
            <Table
              aria-label="Asset rows"
              removeWrapper
              isHeaderSticky
              isStriped
              classNames={{
                base: "min-w-max",
                table: "min-w-max",
                thead: "[&>tr]:bg-white/95 [&>tr]:backdrop-blur-sm",
                th: "h-10 whitespace-nowrap border-b border-slate-200 bg-white/95 px-3 text-[10px] font-bold uppercase tracking-wide text-slate-600",
                td: "max-w-[280px] whitespace-nowrap px-3 py-2 text-[11px] text-slate-600",
                tr: "border-b border-slate-100/60 data-[hover=true]:bg-blue-50/40",
              }}
              selectionMode="none"
              onRowAction={(key) => {
                const rowIndex = Number(key);
                if (Number.isInteger(rowIndex) && rowIndex >= 0 && rowIndex < rows.length) {
                  void handleHighlight(rows[rowIndex]);
                }
              }}
            >
              <TableHeader>
                {columns.map((column) => (
                  <TableColumn key={column}>{column}</TableColumn>
                ))}
              </TableHeader>
              <TableBody items={rows}>
                {(row) => {
                  const rowIndex = rows.indexOf(row);
                  return (
                    <TableRow key={String(rowIndex)}>
                      {columns.map((column) => (
                        <TableCell key={`${rowIndex}-${column}`}>
                          <span
                            className="block truncate"
                            title={formatCellValue(row[column], column)}
                          >
                            {formatCellValue(row[column], column)}
                          </span>
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                }}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="p-10 text-center text-slate-400 italic h-full flex items-center justify-center">No rows found.</div>
        )}
      </div>

      <div className="flex-shrink-0 flex justify-center py-2 bg-slate-50/50 border-t border-slate-100 h-12 items-center">
        {rowsData && rowsData.rows.length > 0 && (
          <Pagination
            total={pageCount}
            showControls
            page={page}
            isCompact
            size="sm"
            color="primary"
            onChange={setPage}
          />
        )}
      </div>
    </div>
  );
});

TableDrawer.displayName = "TableDrawer";
export default TableDrawer;
