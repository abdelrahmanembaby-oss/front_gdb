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
  Button,
  Tooltip,
  Divider,
  Switch,
} from "@heroui/react";
import api from "@/axios/Axios";
import { getBasename } from "@/utils/files";
import { TABLE_HIDDEN_COLUMNS } from "@/utils/data";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedFeatures, selectActiveTableFile, selectSelectedFeatures, setIsIsolated, selectJumpToFeature, setJumpToFeature } from "@/redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { LayerType } from "@/constants/layerTypes";
import { FaTimes, FaSearchPlus, FaFilter } from "react-icons/fa";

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

const getGeometryBounds = (geometries: (GeoJSON.Geometry | null | undefined)[]): [number, number, number, number] | null => {
  if (!geometries || geometries.length === 0) return null;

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

  geometries.forEach(geometry => {
    if (geometry) visitGeometry(geometry);
  });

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
  const selectedFeatures = useSelector(selectSelectedFeatures);
  const jumpToFeature = useSelector(selectJumpToFeature);
  const { zoomToLayer } = useZoomToLayer();

  const [page, setPage] = useState(1);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  useEffect(() => {
    setPage(1);
    setHasLoadedOnce(false);
    // 💡 Professional cleanup: Clear selection when switching assets
    dispatch(setSelectedFeatures(null));
    dispatch(setIsIsolated(false));
    setShowSelectedOnly(false);
  }, [file?.asset_id, dispatch]);

  useEffect(() => {
    dispatch(setIsIsolated(showSelectedOnly));
  }, [showSelectedOnly, dispatch]);

  const fidField = useMemo(() => file?.metadata?.join_field || "griidai_fid", [file]);


  const selectedFids = useMemo(() => {
    if (!selectedFeatures?.features) return new Set<string>();
    return new Set(
      selectedFeatures.features
        .map(f => String(f.properties?.[fidField] ?? f.properties?.griidai_fid))
        .filter(id => id !== "undefined")
    );
  }, [selectedFeatures, fidField]);

  useEffect(() => {
    if (selectedFids.size === 0 && showSelectedOnly) {
      setShowSelectedOnly(false);
    }
  }, [selectedFids.size, showSelectedOnly]);

  // Jump to a specific feature triggered from map popup
  useEffect(() => {
    if (!jumpToFeature || jumpToFeature.assetId !== file?.asset_id) return;
    dispatch(setSelectedFeatures({
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        geometry: null as any,
        properties: { [fidField]: jumpToFeature.fid, griidai_fid: jumpToFeature.fid },
      }],
    }));
    setShowSelectedOnly(true);
    dispatch(setJumpToFeature(null));
  }, [jumpToFeature, file?.asset_id, fidField, dispatch]);

  const {
    data: rowsData,
    isLoading,
    isError,
  } = useQuery<{
    rows: Record<string, unknown>[];
    page: number;
    total: number;
  }>({
    queryKey: ["tableRows", sessionId, file?.asset_id, page, PAGE_SIZE, showSelectedOnly, Array.from(selectedFids)],
    queryFn: async () => {
      if (!file) return { rows: [], page: 1, total: 0 };
      
      const params: any = { 
        session_id: sessionId, 
        asset_id: file.asset_id, 
        page: showSelectedOnly ? 1 : page, 
        page_size: PAGE_SIZE 
      };

      if (showSelectedOnly && selectedFids.size > 0) {
        params.fids = Array.from(selectedFids).join(",");
      }

      const { data } = await api.get("/files/rows", {
        params,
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

  useEffect(() => {
    if (rowsData && !hasLoadedOnce) setHasLoadedOnce(true);
  }, [rowsData, hasLoadedOnce]);

  const handleMergedSelection = useCallback(async (mergedFids: Set<string>) => {
    if (!file || !sessionId) return;

    if (mergedFids.size === 0) {
      dispatch(setSelectedFeatures(null));
      return;
    }

    // Reuse geometries already in Redux — never re-fetch what we have
    const existingFeatures: GeoJSON.Feature[] = (selectedFeatures?.features ?? []).filter(f => {
      const fid = String(f.properties?.[fidField] ?? f.properties?.griidai_fid);
      return mergedFids.has(fid);
    });

    const existingFidSet = new Set(
      existingFeatures.map(f => String(f.properties?.[fidField] ?? f.properties?.griidai_fid))
    );

    const fidsToFetch = Array.from(mergedFids).filter(fid => !existingFidSet.has(fid));

    try {
      let newFeatures: GeoJSON.Feature[] = [];
      if (fidsToFetch.length > 0) {
        const { data } = await api.get("/files/features", {
          params: { session_id: sessionId, asset_id: file.asset_id, fids: fidsToFetch.join(",") },
        });
        newFeatures = (data.features as Array<{ fid: string | number; geometry: GeoJSON.Geometry; properties: Record<string, unknown> }>).map(f => ({
          type: "Feature" as const,
          geometry: f.geometry,
          properties: f.properties ?? {},
        }));
      }

      dispatch(setSelectedFeatures({
        type: "FeatureCollection",
        features: [...existingFeatures, ...newFeatures],
      }));

    } catch (err) {
      // Network failure: preserve existing state, do NOT wipe selection
      console.error("Failed to fetch features", err);
    }
  }, [file, sessionId, dispatch, fidField, selectedFeatures]);

  const handleZoomToSelection = useCallback(() => {
    if (!file || !selectedFeatures?.features || selectedFeatures.features.length === 0) return;
    
    const geometries = selectedFeatures.features.map(f => f.geometry);
    const bounds = getGeometryBounds(geometries);
    
    if (bounds) {
      zoomToLayer({
        layerType: LayerType.VECTOR,
        assetId: file.asset_id,
        name: file.name,
        metadata: file.metadata,
        bounds: bounds,
      });
    }
  }, [file, selectedFeatures, zoomToLayer]);

  const columns = useMemo(() => {
    const firstRow = rowsData?.rows?.[0];
    if (!firstRow) return [];
    return Object.keys(firstRow).filter((key) => !TABLE_HIDDEN_COLUMNS.includes(key));
  }, [rowsData?.rows?.[0]]);

  const rows = rowsData?.rows ?? [];
  const pageCount = rowsData ? Math.max(1, Math.ceil(rowsData.total / PAGE_SIZE)) : 1;

  const currentPageFidSet = useMemo(() => {
    return new Set(
      rows.map((r, idx) => String(r?.[fidField] ?? r?.griidai_fid ?? `row-${page}-${idx}`))
    );
  }, [rows, fidField, page]);

  const handleClearSelection = useCallback(() => {
    dispatch(setSelectedFeatures(null));
  }, [dispatch]);

  return (
    <div className="h-full w-full bg-white flex flex-col overflow-hidden relative">
      <div className="flex-shrink-0 h-9 flex items-center justify-between px-4 pr-14 bg-slate-50 border-b border-slate-200">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center">
          <span className="opacity-70 mr-2">Viewing Asset:</span>
          <span className="text-slate-800 truncate max-w-[200px]">{file?.name ? getBasename(file.name) : "None"}</span>
        </div>
        
        {selectedFids.size > 0 && (
          <div className="flex items-center gap-1 animate-in fade-in slide-in-from-right-2 duration-200">
            <div className="flex items-center gap-2 mr-1">
              <Switch
                size="sm"
                isSelected={showSelectedOnly}
                onValueChange={setShowSelectedOnly}
                classNames={{
                  wrapper: "h-4 w-8 group-data-[selected=true]:bg-blue-600",
                  thumb: "w-3 h-3 group-data-[selected=true]:ml-4",
                }}
              >
                <span className="text-[9px] font-bold text-slate-500 uppercase flex items-center gap-1">
                  <FaFilter size={8} className={showSelectedOnly ? "text-blue-600" : ""} />
                  Show Selected
                </span>
              </Switch>
            </div>

            <Divider orientation="vertical" className="h-4 mx-1" />

            <span className="text-[10px] font-bold text-blue-600 bg-blue-600/10 px-2 py-0.5 rounded-full border border-blue-600/20 flex items-center gap-1">
              {selectedFids.size} {selectedFids.size === 1 ? "feature" : "features"} selected
            </span>
            
            <Divider orientation="vertical" className="h-4 mx-1" />

            <div className="flex items-center gap-0.5">
              <Tooltip content="Zoom to selected features" size="sm" closeDelay={0}>
                <Button
                  isIconOnly
                  size="sm"
                  variant="flat"
                  color="primary"
                  className="h-6 w-6 min-w-6"
                  onPress={handleZoomToSelection}
                >
                  <FaSearchPlus size={10} />
                </Button>
              </Tooltip>

              <Tooltip content="Clear selection" size="sm" closeDelay={0}>
                <Button
                  isIconOnly
                  size="sm"
                  variant="flat"
                  color="danger"
                  className="h-6 w-6 min-w-6"
                  onPress={handleClearSelection}
                >
                  <FaTimes size={10} />
                </Button>
              </Tooltip>
            </div>
          </div>
        )}
      </div>

      <div
        className="table-content flex-1 overflow-auto custom-scrollbar relative transition-opacity"
        style={{ contentVisibility: "auto", containIntrinsicSize: "480px" }}
      >
        {isLoading ? (
          <div className="p-6 space-y-4">
            <Skeleton className="h-6 w-1/3 rounded-md bg-slate-100" />
            <Skeleton className="h-4 w-full rounded-md bg-slate-100" />
            <Skeleton className="h-4 w-5/6 rounded-md bg-slate-100" />
            {!hasLoadedOnce && (
              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 mt-1">
                Preparing data for display... this may take a few seconds.
              </p>
            )}
          </div>
        ) : isError ? (
          <div className="p-10 text-center text-red-500">⚠️ Data unavailable</div>
        ) : rows.length > 0 ? (
          <div className="min-w-0">
            <Table
              aria-label="Asset rows"
              removeWrapper
              isHeaderSticky
              isStriped
              color="primary"
              selectionMode={file?.kind === "vector" ? "multiple" : "none"}
              selectionBehavior="toggle"
              showSelectionCheckboxes={file?.kind === "vector"}
              {...(file?.kind === "vector" ? {
                selectedKeys: selectedFids,
                onSelectionChange: (keys: any) => {
                  const newPageSelection = keys === "all"
                    ? new Set(currentPageFidSet)
                    : new Set(Array.from(keys).map(String));
                  const crossPageFids = new Set(
                    Array.from(selectedFids).filter(fid => !currentPageFidSet.has(fid))
                  );
                  void handleMergedSelection(new Set([...crossPageFids, ...newPageSelection]));
                },
              } : {})}
              classNames={{
                base: "min-w-max",
                table: "min-w-max",
                thead: "[&>tr]:bg-white/95 [&>tr]:backdrop-blur-sm",
                th: "h-10 whitespace-nowrap border-b border-slate-200 bg-white/95 px-3 text-[10px] font-bold uppercase tracking-wide text-slate-600",
                td: "max-w-[280px] whitespace-nowrap px-3 py-2 text-[11px] text-slate-600",
                tr: "border-b border-slate-100/60 cursor-pointer data-[selected=true]:bg-blue-50/60 transition-colors",
              }}
            >
              <TableHeader>
                {columns.map((column) => (
                  <TableColumn key={column}>{column}</TableColumn>
                ))}
              </TableHeader>
              <TableBody items={rows} emptyContent="No rows found.">
                {(row) => {
                  const rowIndex = rows.indexOf(row);
                  const rowFid = String(row?.[fidField] ?? row?.griidai_fid ?? `row-${page}-${rowIndex}`);
                  return (
                    <TableRow key={rowFid}>
                      {columns.map((column) => (
                        <TableCell key={`${rowFid}-${column}`}>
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
