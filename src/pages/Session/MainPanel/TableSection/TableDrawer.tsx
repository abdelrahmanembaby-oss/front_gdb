import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Skeleton,
  Pagination,
  Button,
  Tooltip,
  Divider,
  Switch,
} from "@heroui/react";
import api from "@/axios/Axios";
import { TABLE_HIDDEN_COLUMNS } from "@/utils/data";
import { useDispatch, useSelector } from "react-redux";
import { setSelectedFeatureFidsForAsset, clearSelectedFeatureFids, selectActiveTableAssetId, selectSelectedFeatureFidsByAsset, setIsIsolated, selectJumpToFeature, setJumpToFeature, setFlashFeature, selectColumnVisibility, setSelectionMode, resetColumnVisibility } from "@/redux/slices/mapSlice";
import ColumnChooser from "./ColumnChooser";
import { useZoomToLayer } from "@/hooks/useZoomToLayer";
import { LayerType } from "@/constants/layerTypes";
import { FaTimes, FaSearchPlus, FaFilter } from "react-icons/fa";
import AttributeSelectPanel, { type AttributeRuleInput } from "./AttributeSelectPanel";
import type { SessionFile } from "@/types/session.types";
import { queryKeys } from "@/utils/queryKeys";
import { buildTableSchemaKey } from "@/utils/tableVisibility";
interface TableDrawerProps {}

const PAGE_SIZE = 25;
const COL_WIDTH = 150;
const ROW_HEIGHT = 36;
const HEADER_HEIGHT = 40;
const CHECKBOX_WIDTH = 36;
const MAX_ATTRIBUTE_SELECTION = 20000;

interface FeaturePageResponse {
  fid: string;
  page: number;
  page_size: number;
  row_number: number;
}

interface TableRowsResponse {
  rows: Record<string, unknown>[];
  page: number;
  total: number;
  absolute_total?: number;
  columns?: string[];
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
  const activeTableAssetId = useSelector(selectActiveTableAssetId);
  const selectedFeatureFidsByAsset = useSelector(selectSelectedFeatureFidsByAsset);
  const jumpToFeature = useSelector(selectJumpToFeature);
  const columnVisibility = useSelector(selectColumnVisibility);
  const { zoomToLayer } = useZoomToLayer();

  const [page, setPage] = useState(1);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [showAttributeSelect, setShowAttributeSelect] = useState(false);
  const [attributeFilterRules, setAttributeFilterRules] = useState<AttributeRuleInput[]>([]);
  const [attributeSelectionState, setAttributeSelectionState] = useState<{
    status: "idle" | "loading" | "selected" | "too_many" | "error";
    total: number | null;
    absoluteTotal: number | null;
    selected: number | null;
  }>({ status: "idle", total: null, absoluteTotal: null, selected: null });
  const [copiedCell, setCopiedCell] = useState<string | null>(null);
  const prevAssetIdRef = useRef<string | undefined>(undefined);
  const tableScrollRef = useRef<HTMLDivElement>(null);

  const { data: sessionFiles = [] } = useQuery<SessionFile[]>({
    queryKey: queryKeys.catalogFiles(sessionId || ""),
    queryFn: async () => {
      if (!sessionId) return [];
      const res = await api.get("/files", {
        params: { session_id: sessionId, include_action_required: true, include_processing: true },
      });
      return res.data.files || [];
    },
    enabled: !!sessionId,
    staleTime: 30000,
  });

  const file = useMemo(
    () => sessionFiles.find((item) => item.asset_id === activeTableAssetId) ?? null,
    [sessionFiles, activeTableAssetId]
  );

  useEffect(() => {
    const prevAssetId = prevAssetIdRef.current;
    prevAssetIdRef.current = activeTableAssetId ?? undefined;

    setPage(1);
    setHasLoadedOnce(false);
    dispatch(setIsIsolated(false));
    dispatch(setSelectionMode("normal"));
    setShowSelectedOnly(false);
    setAttributeFilterRules([]);
    setAttributeSelectionState({ status: "idle", total: null, absoluteTotal: null, selected: null });

    if (prevAssetId && activeTableAssetId && prevAssetId !== activeTableAssetId) {
      dispatch(clearSelectedFeatureFids({ assetId: prevAssetId }));
    }
  }, [activeTableAssetId, dispatch]);

  useEffect(() => {
    dispatch(setIsIsolated(showSelectedOnly));
  }, [showSelectedOnly, dispatch]);

  const fidField = useMemo(() => file?.metadata?.join_field || "griidai_fid", [file]);
  const displayName = useMemo(() => file?.display_name || file?.name || "Table", [file?.display_name, file?.name]);

  const selectedFids = useMemo(() => {
    if (!activeTableAssetId) return new Set<string>();
    return new Set(selectedFeatureFidsByAsset[activeTableAssetId] || []);
  }, [selectedFeatureFidsByAsset, activeTableAssetId]);

  useEffect(() => {
    if (selectedFids.size === 0 && showSelectedOnly) {
      setShowSelectedOnly(false);
    }
  }, [selectedFids.size, showSelectedOnly]);

  const [isJumpingToPage, setIsJumpingToPage] = useState(false);

  useEffect(() => {
    if (!jumpToFeature || jumpToFeature.assetId !== activeTableAssetId || !sessionId) return;

    let cancelled = false;
    const fid = String(jumpToFeature.fid);

    const jumpToRowPage = async () => {
      if (!activeTableAssetId) return;
      dispatch(setSelectedFeatureFidsForAsset({
        assetId: activeTableAssetId,
        fids: [fid],
      }));
      setShowSelectedOnly(false);
      setAttributeFilterRules([]);
      setIsJumpingToPage(true);

      try {
        const { data } = await api.get<FeaturePageResponse>("/files/feature_page", {
          params: {
            session_id: sessionId,
            asset_id: activeTableAssetId,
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
          setIsJumpingToPage(false);
          dispatch(setJumpToFeature(null));
        }
      }
    };

    void jumpToRowPage();

    return () => {
      cancelled = true;
      setIsJumpingToPage(false);
    };
  }, [jumpToFeature, activeTableAssetId, sessionId, dispatch]);

  const {
    data: rowsData,
    isLoading,
    isFetching,
    isError,
  } = useQuery<TableRowsResponse>({
    queryKey: [
      "tableRows",
      sessionId,
      activeTableAssetId,
      page,
      PAGE_SIZE,
      attributeFilterRules,
      showSelectedOnly ? Array.from(selectedFids) : null,
    ],
    queryFn: async () => {
      if (!activeTableAssetId) return { rows: [], page: 1, total: 0 };

      let data: TableRowsResponse;
      if (attributeFilterRules.length > 0) {
        const response = await api.post<TableRowsResponse>(
          "/files/rows/query",
          {
            asset_id: activeTableAssetId,
            page,
            page_size: PAGE_SIZE,
            rules: attributeFilterRules,
          },
          { params: { session_id: sessionId } }
        );
        data = response.data;
      } else {
        if (showSelectedOnly && selectedFids.size > 0) {
          const response = await api.post<TableRowsResponse>(
            "/files/rows/selection",
            {
              asset_id: activeTableAssetId,
              fids: Array.from(selectedFids),
            },
            {
              params: {
                session_id: sessionId || "",
                page: 1,
                page_size: PAGE_SIZE,
              },
            }
          );
          data = response.data;
        } else {
          const response = await api.get<TableRowsResponse>("/files/rows", {
            params: {
              session_id: sessionId || "",
              asset_id: activeTableAssetId,
              page,
              page_size: PAGE_SIZE,
            },
          });
          data = response.data;
        }
      }

      return {
        rows: Array.isArray(data.rows) ? data.rows : [],
        page: data.page ?? 1,
        total: data.total ?? 0,
        absolute_total: data.absolute_total,
        columns: Array.isArray(data.columns) ? data.columns : undefined,
      };
    },
    enabled: !!activeTableAssetId && !!sessionId,
    staleTime: 60000,
    gcTime: 5 * 60000,
    placeholderData: (previousData) => previousData,
  });

  useEffect(() => {
    if (rowsData && !hasLoadedOnce) setHasLoadedOnce(true);
  }, [rowsData, hasLoadedOnce]);

  const handleMergedSelection = useCallback(async (mergedFids: Set<string>) => {
    if (!activeTableAssetId || !sessionId) return;
    if (mergedFids.size === 0) {
      dispatch(clearSelectedFeatureFids({ assetId: activeTableAssetId }));
      return;
    }
    dispatch(setSelectedFeatureFidsForAsset({
      assetId: activeTableAssetId,
      fids: Array.from(mergedFids),
    }));
  }, [activeTableAssetId, sessionId, dispatch]);

  const [isZooming, setIsZooming] = useState(false);

  const handleZoomToSelection = useCallback(async () => {
    if (!activeTableAssetId || !file) return;
    const fids = Array.from(selectedFids);
    if (fids.length === 0) return;
    setIsZooming(true);
    try {
      const { data } = await api.post<{ bounds_wgs84: [number, number, number, number] | null }>(
          "/files/feature_bounds/query",
          {
          asset_id: activeTableAssetId,
          fids,
        },
        { params: { session_id: sessionId } }
      );
      if (data?.bounds_wgs84 && data.bounds_wgs84.length === 4) {
        zoomToLayer({
          layerType: LayerType.VECTOR,
          assetId: activeTableAssetId,
          name: file.name,
          metadata: file.metadata,
          bounds: data.bounds_wgs84,
        });
      }
    } catch (err) {
      console.warn("feature_bounds lookup failed", err);
    } finally {
      setIsZooming(false);
    }
  }, [activeTableAssetId, file, selectedFids, sessionId, zoomToLayer]);

  const columns = useMemo(() => {
    if (Array.isArray(rowsData?.columns) && rowsData.columns.length > 0) {
      return rowsData.columns.filter((key) => !TABLE_HIDDEN_COLUMNS.includes(key));
    }
    const firstRow = rowsData?.rows?.[0];
    if (!firstRow) return [];
    return Object.keys(firstRow).filter((key) => !TABLE_HIDDEN_COLUMNS.includes(key));
  }, [rowsData]);

  const schemaKey = useMemo(
    () =>
      activeTableAssetId && columns.length > 0
        ? buildTableSchemaKey(activeTableAssetId, columns)
        : null,
    [activeTableAssetId, columns]
  );

  const visibleColumns = useMemo(() => {
    if (!schemaKey) return columns;
    const vis = columnVisibility[schemaKey];
    if (vis === undefined) return columns;
    const visSet = new Set(vis);
    return columns.filter(c => visSet.has(c));
  }, [columns, columnVisibility, schemaKey]);

  const canResetColumns = useMemo(() => {
    if (!schemaKey) return false;
    const configured = columnVisibility[schemaKey];
    if (configured === undefined) return false;
    return visibleColumns.length < columns.length;
  }, [schemaKey, columnVisibility, visibleColumns.length, columns.length]);

  const rows = rowsData?.rows ?? [];
  const pageCount = rowsData ? Math.max(1, Math.ceil(rowsData.total / PAGE_SIZE)) : 1;
  const isVector = file?.kind === "vector";
  const statusBadgeClass = "text-[10px] font-medium text-slate-600 bg-slate-100/70 px-2 py-0.5 rounded-full border border-slate-200 whitespace-nowrap";
  const selectionBadgeClass = "text-[10px] font-bold text-blue-600 bg-blue-600/10 px-2 py-0.5 rounded-full border border-blue-600/20 flex items-center gap-1";

  const attributeStatusText = useMemo(() => {
    if (attributeSelectionState.status === "loading") return "Selecting matches on map...";
    if (attributeSelectionState.status === "selected" && attributeSelectionState.total === 0) return "No matches";
    if (attributeSelectionState.status === "too_many") {
      return `Matched ${attributeSelectionState.total?.toLocaleString() ?? 0}. Too many to select (limit ${MAX_ATTRIBUTE_SELECTION.toLocaleString()})`;
    }
    if (attributeSelectionState.status === "error") return "Couldn’t select matches on map";
    return null;
  }, [attributeSelectionState.status, attributeSelectionState.total]);

  const selectedBadgeText = useMemo(() => {
    const absoluteTotal =
      attributeSelectionState.absoluteTotal ??
      rowsData?.absolute_total ??
      (file?.metadata?.feature_count as number | undefined);

    if (absoluteTotal && absoluteTotal > 0) {
      return `Selected ${selectedFids.size.toLocaleString()} of ${absoluteTotal.toLocaleString()}`;
    }
    return `${selectedFids.size.toLocaleString()} ${
      selectedFids.size === 1 ? "feature" : "features"
    } selected`;
  }, [
    attributeSelectionState.absoluteTotal,
    rowsData?.absolute_total,
    file?.metadata?.feature_count,
    selectedFids.size,
  ]);

  const currentPageFidSet = useMemo(() => {
    return new Set(
      rows.map((r, idx) => String(r?.[fidField] ?? r?.griidai_fid ?? `row-${page}-${idx}`))
    );
  }, [rows, fidField, page]);

  const handleClearSelection = useCallback(() => {
    if (!activeTableAssetId) return;
    dispatch(clearSelectedFeatureFids({ assetId: activeTableAssetId }));
  }, [dispatch, activeTableAssetId]);

  const handleApplyAttributeFilter = useCallback((rules: AttributeRuleInput[]) => {
    if (!activeTableAssetId) return;
    dispatch(setSelectionMode("attribute_locked"));
    setAttributeFilterRules(rules);
    setShowSelectedOnly(false);
    setPage(1);
    setShowAttributeSelect(false);
    dispatch(clearSelectedFeatureFids({ assetId: activeTableAssetId }));
  }, [dispatch, activeTableAssetId]);

  const handleClearAttributeFilter = useCallback(() => {
    dispatch(setSelectionMode("normal"));
    setAttributeFilterRules([]);
    setPage(1);
    setShowSelectedOnly(false);
    setAttributeSelectionState({ status: "idle", total: null, absoluteTotal: null, selected: null });
    if (activeTableAssetId) {
      dispatch(clearSelectedFeatureFids({ assetId: activeTableAssetId }));
    }
  }, [dispatch, activeTableAssetId]);

  useEffect(() => {
    if (!activeTableAssetId || !sessionId) return;
    if (!isVector || attributeFilterRules.length === 0) {
      setAttributeSelectionState({ status: "idle", total: null, absoluteTotal: null, selected: null });
      return;
    }
    const total = rowsData?.total;
    const absoluteTotal = rowsData?.absolute_total ?? rowsData?.total;
    if (total === undefined || total === null) return;

    let cancelled = false;
    const run = async () => {
      if (total === 0) {
        dispatch(clearSelectedFeatureFids({ assetId: activeTableAssetId }));
        setShowSelectedOnly(false);
        setAttributeSelectionState({ status: "selected", total, absoluteTotal, selected: 0 });
        return;
      }

      if (total > MAX_ATTRIBUTE_SELECTION) {
        dispatch(clearSelectedFeatureFids({ assetId: activeTableAssetId }));
        setShowSelectedOnly(false);
        setAttributeSelectionState({ status: "too_many", total, absoluteTotal, selected: null });
        return;
      }

      setAttributeSelectionState({ status: "loading", total, absoluteTotal, selected: null });
      try {
        const { data } = await api.post<{ fids: string[] }>(
          "/files/feature_ids",
          {
            asset_id: activeTableAssetId,
            rules: attributeFilterRules,
            limit: Math.min(total, MAX_ATTRIBUTE_SELECTION),
          },
          { params: { session_id: sessionId } }
        );
        if (cancelled) return;
        const fids = Array.isArray(data?.fids) ? data.fids : [];
        dispatch(setSelectedFeatureFidsForAsset({
          assetId: activeTableAssetId,
          fids,
        }));
        setShowSelectedOnly(true);
        setAttributeSelectionState({ status: "selected", total, absoluteTotal, selected: fids.length });
      } catch (err) {
        if (cancelled) return;
        setAttributeSelectionState({ status: "error", total, absoluteTotal, selected: null });
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [attributeFilterRules, rowsData?.total, rowsData?.absolute_total, activeTableAssetId, sessionId, dispatch, isVector]);

  const handleRowToggle = useCallback((rowFid: string) => {
    const currentPageSelected = new Set(
      Array.from(selectedFids).filter(fid => currentPageFidSet.has(fid))
    );
    if (currentPageSelected.has(rowFid)) {
      currentPageSelected.delete(rowFid);
    } else {
      currentPageSelected.add(rowFid);
    }
    const crossPageFids = new Set(
      Array.from(selectedFids).filter(fid => !currentPageFidSet.has(fid))
    );
    const mergedSelection = new Set([...crossPageFids, ...currentPageSelected]);
    const addedFids = Array.from(mergedSelection).filter(fid => !selectedFids.has(fid));
    if (addedFids.length > 0 && file?.asset_id) {
      dispatch(setFlashFeature({ assetId: file.asset_id, fid: addedFids[0], nonce: Date.now() }));
    }
    void handleMergedSelection(mergedSelection);
  }, [selectedFids, currentPageFidSet, file, dispatch, handleMergedSelection]);

  const colVirtualizer = useVirtualizer({
    count: visibleColumns.length,
    getScrollElement: () => tableScrollRef.current,
    estimateSize: () => COL_WIDTH,
    horizontal: true,
    overscan: 3,
  });

  const virtualCols = colVirtualizer.getVirtualItems();
  const totalColWidth = colVirtualizer.getTotalSize();
  const paddingLeft = virtualCols.length > 0 ? virtualCols[0].start : 0;
  const paddingRight = virtualCols.length > 0
    ? totalColWidth - virtualCols[virtualCols.length - 1].end
    : 0;

  return (
    <div className="h-full w-full bg-white flex flex-col overflow-hidden relative">
      {/* Toolbar */}
      <div className="flex-shrink-0 h-9 flex items-center justify-between px-4 pr-14 bg-slate-50 border-b border-slate-200 gap-2">
        <div className="flex items-center gap-2 flex-shrink-0">
          {file && (
            <div className="flex items-center gap-2 px-2 py-1 rounded-md border border-slate-200 bg-white/80 shadow-sm">
              <span
                className="text-[11px] font-mono text-slate-700 max-w-[200px] truncate"
                title={displayName}
                >
                {displayName}
                </span>
                </div>
                )}
                {columns.length > 0 && file?.asset_id && (
                <ColumnChooser columns={columns} assetId={file.asset_id} />
                )}
          {columns.length > 0 && file?.asset_id && canResetColumns && (
            <Button
              size="sm"
              variant="flat"
              className="h-6 text-[10px] px-2"
              onPress={() => dispatch(resetColumnVisibility({ assetId: file.asset_id }))}
            >
              Reset Columns
            </Button>
          )}
          <Button
            size="sm"
            variant="flat"
            className="h-6 text-[10px] px-2"
            onPress={() => setShowAttributeSelect(v => !v)}
          >
            Select by Attribute
          </Button>
          {attributeFilterRules.length > 0 && (
            <>
              {isVector && attributeSelectionState.status !== "idle" && attributeStatusText && (
                <span className={statusBadgeClass}>
                  {attributeStatusText}
                </span>
              )}
              <Tooltip content="Clear selection" size="sm" closeDelay={0}>
                <Button
                  isIconOnly
                  size="sm"
                  variant="flat"
                  color="danger"
                  className="h-6 w-6 min-w-6"
                  onPress={handleClearAttributeFilter}
                >
                  <FaTimes size={10} />
                </Button>
              </Tooltip>
            </>
          )}
        </div>

        {selectedFids.size > 0 && isVector && (
          <div className="flex items-center gap-1 animate-in fade-in slide-in-from-right-2 duration-200 flex-shrink-0">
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
                  Show Only Selected
                </span>
              </Switch>
            </div>

            <Divider orientation="vertical" className="h-4 mx-1" />

            <span className={selectionBadgeClass}>
              {selectedBadgeText}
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
                  isLoading={isZooming}
                  isDisabled={isZooming}
                  onPress={handleZoomToSelection}
                >
                  {!isZooming && <FaSearchPlus size={10} />}
                </Button>
              </Tooltip>

              {attributeFilterRules.length === 0 && (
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
              )}
            </div>
          </div>
        )}
      </div>

      {showAttributeSelect && (
        <AttributeSelectPanel
          columns={columns}
          schema={file?.metadata?.schema}
          assetId={file?.asset_id}
          sessionId={sessionId}
          initialRules={attributeFilterRules}
          onApply={handleApplyAttributeFilter}
          onClose={() => setShowAttributeSelect(false)}
        />
      )}

      {/* Table content */}
      <div className="flex-1 overflow-auto custom-scrollbar relative transition-opacity" ref={tableScrollRef}>
        {isLoading || isFetching || isJumpingToPage ? (
          <div className="p-6 space-y-4">
            <Skeleton className="h-6 w-1/3 rounded-md bg-slate-100" />
            <Skeleton className="h-4 w-full rounded-md bg-slate-100" />
            <Skeleton className="h-4 w-5/6 rounded-md bg-slate-100" />
            {isJumpingToPage && !isFetching ? (
              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 mt-1">
                Locating row…
              </p>
            ) : !hasLoadedOnce ? (
              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 mt-1">
                Preparing data for display... this may take a few seconds.
              </p>
            ) : null}
          </div>
        ) : isError ? (
          <div className="p-10 text-center text-red-500">⚠️ Data unavailable</div>
        ) : rows.length > 0 ? (
          <div style={{ minWidth: totalColWidth + (isVector ? CHECKBOX_WIDTH : 0) }}>

            {/* Header row */}
            <div
              className="sticky top-0 z-30 flex bg-slate-100 backdrop-blur-sm border-b border-slate-200"
              style={{ height: HEADER_HEIGHT }}
            >
              {isVector && (
                <div
                  className="sticky left-0 z-20 bg-slate-100/95 border-r border-slate-200 flex items-center justify-center flex-shrink-0"
                  style={{ width: CHECKBOX_WIDTH }}
                />
              )}
              <div className="flex" style={{ paddingLeft, paddingRight }}>
                {virtualCols.map(vc => (
                  <div
                    key={vc.key}
                    className="flex-shrink-0 flex items-center px-3 border-r border-slate-100 text-[10px] font-bold uppercase tracking-wide text-slate-600 whitespace-nowrap overflow-hidden"
                    style={{ width: vc.size, height: HEADER_HEIGHT }}
                    title={visibleColumns[vc.index]}
                  >
                    <span className="truncate">{visibleColumns[vc.index]}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Data rows */}
            {visibleColumns.length === 0 ? (
              <div className="p-10 text-center text-slate-400 italic h-full flex items-center justify-center border-b border-slate-100">
                All columns are hidden. Use Columns to show fields.
              </div>
            ) : rows.map((row, rowIndex) => {
              const rowFid = String(row?.[fidField] ?? row?.griidai_fid ?? `row-${page}-${rowIndex}`);
              const isSelected = selectedFids.has(rowFid);
              return (
                <div
                  key={rowFid}
                  className={`flex border-b border-slate-100/60 transition-colors ${isSelected ? "bg-blue-50/60" : rowIndex % 2 === 0 ? "bg-white" : "bg-slate-100/50"} ${isVector ? "cursor-pointer hover:bg-blue-50/40" : ""}`}
                  style={{ height: ROW_HEIGHT }}
                  onClick={isVector ? () => handleRowToggle(rowFid) : undefined}
                >
                  {isVector && (
                    <div
                      className="sticky left-0 z-10 border-r border-slate-100 flex items-center justify-center flex-shrink-0"
                      style={{ width: CHECKBOX_WIDTH, background: isSelected ? "#dbeafe" : rowIndex % 2 === 0 ? "#ffffff" : "#f1f5f980" }}
                      onClick={e => { e.stopPropagation(); handleRowToggle(rowFid); }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleRowToggle(rowFid)}
                        className="w-3 h-3 accent-blue-600 cursor-pointer"
                        onClick={e => e.stopPropagation()}
                      />
                    </div>
                  )}
                  <div className="flex" style={{ paddingLeft, paddingRight }}>
                    {virtualCols.map(vc => {
                      const col = visibleColumns[vc.index];
                      const cellVal = formatCellValue(row[col], col);
                      return (
                        <div
                          key={vc.key}
                          className="flex-shrink-0 flex items-center px-3 border-r border-slate-100/60 text-[11px] text-slate-600 overflow-hidden cursor-pointer"
                          style={{ width: vc.size, height: ROW_HEIGHT }}
                          title={cellVal}
                          onContextMenu={e => {
                            e.preventDefault();
                            const cellKey = `${rowFid}-${col}`;
                            void navigator.clipboard.writeText(cellVal).then(() => {
                              setCopiedCell(cellKey);
                              setTimeout(() => setCopiedCell(null), 1200);
                            });
                          }}
                        >
                          {copiedCell === `${rowFid}-${col}` ? (
                            <span className="truncate text-green-600 font-medium">Copied!</span>
                          ) : (
                            <span className="truncate">{cellVal}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-10 text-center text-slate-400 italic h-full flex items-center justify-center">No rows found.</div>
        )}
      </div>

      <div className="flex-shrink-0 flex items-center justify-between px-4 py-2 bg-slate-50/50 border-t border-slate-100 h-12">
        <div className="min-w-[100px]">
          {rowsData && (
            <span className="text-[10px] font-bold font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 shadow-sm">
              {(rowsData.absolute_total ?? rowsData.total).toLocaleString()} rows
            </span>
          )}
        </div>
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
        <div className="min-w-[80px]" /> {/* Spacer to center pagination */}
      </div>
    </div>
  );
});

TableDrawer.displayName = "TableDrawer";
export default TableDrawer;
