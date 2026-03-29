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
import { setSelectedFeatureFidsForAsset, clearSelectedFeatureFids, selectActiveTableFile, selectSelectedFeatureFidsByAsset, setIsIsolated, selectJumpToFeature, setJumpToFeature, setFlashFeature } from "@/redux/slices/mapSlice";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { LayerType } from "@/constants/layerTypes";
import { FaTimes, FaSearchPlus, FaFilter } from "react-icons/fa";
import AttributeSelectPanel from "./AttributeSelectPanel";

interface TableDrawerProps {}

const PAGE_SIZE = 10;
interface FeaturePageResponse {
  fid: string;
  page: number;
  page_size: number;
  row_number: number;
}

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

const TableDrawer: React.FC<TableDrawerProps> = React.memo(() => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const file = useSelector(selectActiveTableFile);
  const selectedFeatureFidsByAsset = useSelector(selectSelectedFeatureFidsByAsset);
  const jumpToFeature = useSelector(selectJumpToFeature);
  const { zoomToLayer } = useZoomToLayer();

  const [page, setPage] = useState(1);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [showAttributeSelect, setShowAttributeSelect] = useState(false);
  const prevAssetIdRef = React.useRef<string | undefined>(undefined);

  useEffect(() => {
    const prevAssetId = prevAssetIdRef.current;
    prevAssetIdRef.current = file?.asset_id;

    setPage(1);
    setHasLoadedOnce(false);
    dispatch(setIsIsolated(false));
    setShowSelectedOnly(false);

    // Clear selection only when switching to a different asset, not when
    // reopening the same table after closing it.
    if (prevAssetId && file?.asset_id && prevAssetId !== file.asset_id) {
      dispatch(clearSelectedFeatureFids({ assetId: prevAssetId }));
    }
  }, [file?.asset_id, dispatch]);

  useEffect(() => {
    dispatch(setIsIsolated(showSelectedOnly));
  }, [showSelectedOnly, dispatch]);

  const fidField = useMemo(() => file?.metadata?.join_field || "griidai_fid", [file]);


  const selectedFids = useMemo(() => {
    if (!file?.asset_id) return new Set<string>();
    return new Set(selectedFeatureFidsByAsset[file.asset_id] || []);
  }, [selectedFeatureFidsByAsset, file?.asset_id]);

  useEffect(() => {
    if (selectedFids.size === 0 && showSelectedOnly) {
      setShowSelectedOnly(false);
    }
  }, [selectedFids.size, showSelectedOnly]);

  // Jump to a specific feature triggered from map popup
  useEffect(() => {
    if (!jumpToFeature || jumpToFeature.assetId !== file?.asset_id || !sessionId) return;

    let cancelled = false;
    const fid = String(jumpToFeature.fid);

    const jumpToRowPage = async () => {
      dispatch(setSelectedFeatureFidsForAsset({
        assetId: file.asset_id,
        fids: [fid],
      }));
      setShowSelectedOnly(false);

      try {
        const { data } = await api.get<FeaturePageResponse>("/files/feature_page", {
          params: {
            session_id: sessionId,
            asset_id: file.asset_id,
            fid,
            page_size: PAGE_SIZE,
          },
        });
        if (!cancelled && data?.page) {
          setPage(data.page);
        }
      } catch (err) {
        console.warn("feature_page lookup failed", err);
        if (!cancelled) setPage(1);
      } finally {
        if (!cancelled) {
          dispatch(setJumpToFeature(null));
        }
      }
    };

    void jumpToRowPage();

    return () => {
      cancelled = true;
    };
  }, [jumpToFeature, file?.asset_id, sessionId, dispatch]);

  const {
    data: rowsData,
    isLoading,
    isFetching,
    isError,
  } = useQuery<{
    rows: Record<string, unknown>[];
    page: number;
    total: number;
  }>({
    queryKey: [
      "tableRows",
      sessionId,
      file?.asset_id,
      page,
      PAGE_SIZE,
      showSelectedOnly ? Array.from(selectedFids) : null,
    ],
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
      dispatch(clearSelectedFeatureFids({ assetId: file.asset_id }));
      return;
    }
    dispatch(setSelectedFeatureFidsForAsset({
      assetId: file.asset_id,
      fids: Array.from(mergedFids),
    }));
  }, [file, sessionId, dispatch]);

  const handleZoomToSelection = useCallback(async () => {
    if (!file) return;

    const fids = Array.from(selectedFids);
    if (fids.length > 0) {
      try {
        const { data } = await api.get<{ bounds_wgs84: [number, number, number, number] | null }>(
          "/files/feature_bounds",
          { params: { session_id: sessionId, asset_id: file.asset_id, fids: fids.join(",") } }
        );
        if (data?.bounds_wgs84 && data.bounds_wgs84.length === 4) {
          zoomToLayer({
            layerType: LayerType.VECTOR,
            assetId: file.asset_id,
            name: file.name,
            metadata: file.metadata,
            bounds: data.bounds_wgs84,
          });
          return;
        }
      } catch (err) {
        console.warn("feature_bounds lookup failed", err);
      }
    }
  }, [file, selectedFids, sessionId, zoomToLayer]);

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
    if (!file?.asset_id) return;
    dispatch(clearSelectedFeatureFids({ assetId: file.asset_id }));
  }, [dispatch, file?.asset_id]);

  return (
    <div className="h-full w-full bg-white flex flex-col overflow-hidden relative">
      <div className="flex-shrink-0 h-9 flex items-center justify-between px-4 pr-14 bg-slate-50 border-b border-slate-200">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center">
          <span className="opacity-70 mr-2">Viewing Asset:</span>
          <span className="text-slate-800 truncate max-w-[200px]">{file?.name ? getBasename(file.name) : "None"}</span>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="flat"
            className="h-6 text-[10px] px-2"
            onPress={() => setShowAttributeSelect(v => !v)}
          >
            Select by Attribute
          </Button>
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

      {showAttributeSelect && (
        <AttributeSelectPanel
          columns={columns}
          assetId={file?.asset_id}
          sessionId={sessionId}
          onSelected={(fids) => {
            if (file?.asset_id) {
              dispatch(setSelectedFeatureFidsForAsset({ assetId: file.asset_id, fids }));
              setShowSelectedOnly(true);
            }
          }}
          onClose={() => setShowAttributeSelect(false)}
        />
      )}

      <div
        className="table-content flex-1 overflow-auto custom-scrollbar relative transition-opacity"
        style={{ contentVisibility: "auto", containIntrinsicSize: "480px" }}
      >
        {isLoading || isFetching ? (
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
                  const mergedSelection = new Set([...crossPageFids, ...newPageSelection]);
                  const addedFids = Array.from(mergedSelection).filter(fid => !selectedFids.has(fid));
                  if (addedFids.length > 0 && file?.asset_id) {
                    dispatch(setFlashFeature({ assetId: file.asset_id, fid: addedFids[0], nonce: Date.now() }));
                  }
                  void handleMergedSelection(mergedSelection);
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
