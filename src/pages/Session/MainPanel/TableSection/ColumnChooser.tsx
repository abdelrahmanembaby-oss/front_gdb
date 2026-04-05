import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Button, Popover, PopoverTrigger, PopoverContent } from "@heroui/react";
import { FaColumns } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import {
  selectColumnVisibility,
  setColumnVisibility,
} from "@/redux/slices/mapSlice";

interface ColumnChooserProps {
  columns: string[];
  assetId: string;
}

const LS_KEY = (assetId: string) => `griidai_col_vis_${assetId}`;
const ROW_HEIGHT = 28;
const MAX_LIST_HEIGHT = 380;

type ListItem = { kind: "column"; name: string; checked: boolean };

const ColumnChooser: React.FC<ColumnChooserProps> = ({ columns, assetId }) => {
  const dispatch = useDispatch();
  const columnVisibility = useSelector(selectColumnVisibility);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  const visibleSet = useMemo<Set<string> | null>(() => {
    const vis = columnVisibility[assetId];
    if (vis === undefined) return null;
    return new Set(vis);
  }, [columnVisibility, assetId]);

  const isVisible = useCallback(
    (col: string) => (visibleSet === null ? true : visibleSet.has(col)),
    [visibleSet]
  );

  // Hydrate from localStorage on mount / assetId change
  useEffect(() => {
    if (!assetId || columns.length === 0) return;
    try {
      const raw = localStorage.getItem(LS_KEY(assetId));
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.every(v => typeof v === "string")) return;
      const colSet = new Set(columns);
      const valid = parsed.filter(c => colSet.has(c));
      if (valid.length < columns.length) {
        dispatch(setColumnVisibility({ assetId, visibleColumns: valid }));
      }
    } catch {
      // ignore malformed localStorage
    }
  }, [assetId, columns.length, dispatch]);

  const searchLower = useMemo(() => search.toLowerCase(), [search]);

  const matchSet = useMemo(() => {
    if (!searchLower) return null;
    const set = new Set<string>();
    for (const col of columns) {
      if (col.toLowerCase().includes(searchLower)) set.add(col);
    }
    return set;
  }, [columns, searchLower]);

  const matchedColumns = useMemo(
    () => (matchSet ? columns.filter(c => matchSet.has(c)) : []),
    [columns, matchSet]
  );

  const otherColumns = useMemo(
    () => (matchSet ? columns.filter(c => !matchSet.has(c)) : columns),
    [columns, matchSet]
  );

  // Auto-focus search on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchRef.current?.focus(), 50);
    } else {
      setSearch("");
    }
  }, [isOpen]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      setPortalEl(document.body);
    }
  }, []);

  const visibleCount = useMemo(
    () => (visibleSet === null ? columns.length : visibleSet.size),
    [visibleSet, columns.length]
  );

  const commit = useCallback(
    (next: string[]) => {
      dispatch(setColumnVisibility({ assetId, visibleColumns: next }));
      if (next.length < columns.length) {
        localStorage.setItem(LS_KEY(assetId), JSON.stringify(next));
      } else {
        localStorage.removeItem(LS_KEY(assetId));
      }
    },
    [assetId, columns.length, dispatch]
  );

  const handleToggleColumn = useCallback(
    (col: string) => {
      const current = visibleSet ?? new Set(columns);
      const next = new Set(current);
      if (next.has(col)) {
        if (next.size === 1) return; // prevent deselecting last
        next.delete(col);
      } else {
        next.add(col);
      }
      commit(Array.from(next));
    },
    [visibleSet, columns, commit]
  );

  const scopedColumns = useMemo(() => {
    if (!searchLower) return columns;
    return matchedColumns;
  }, [columns, searchLower, matchedColumns]);

  const hasSearch = searchLower.length > 0;
  const scopedIsEmpty = hasSearch && scopedColumns.length === 0;

  const handleSelectAll = useCallback(() => {
    const current = visibleSet ?? new Set(columns);
    const next = new Set(current);
    for (const c of scopedColumns) next.add(c);
    commit(Array.from(next));
  }, [visibleSet, columns, scopedColumns, commit]);

  const handleDeselectAll = useCallback(() => {
    const current = visibleSet ?? new Set(columns);
    const next = new Set(current);
    for (const c of columns) next.delete(c);
    commit(Array.from(next));
  }, [visibleSet, columns, commit]);

  const isCustomized = visibleSet !== null && visibleSet.size < columns.length;

  return (
    <Popover
      placement="bottom-start"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      shouldCloseOnBlur
      portalContainer={portalEl ?? undefined}
      offset={6}
    >
      <PopoverTrigger>
        <Button
          size="sm"
          variant="flat"
          className={`h-6 text-[10px] px-2 gap-1 ${isCustomized ? "text-blue-600 bg-blue-50" : ""}`}
        >
          <FaColumns size={9} />
          {isCustomized ? `Columns (${visibleCount}/${columns.length})` : "Columns"}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="p-0 w-72 shadow-lg border border-slate-200 rounded-lg overflow-hidden">
        {/* Header */}
        <div className="px-3 pt-3 pb-2 border-b border-slate-100 bg-white sticky top-0 z-10">
          <input
            ref={searchRef}
            type="text"
            placeholder={`Search ${columns.length} columns…`}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full text-[11px] px-2 py-1.5 border border-slate-200 rounded bg-white focus:outline-none focus:border-blue-400 mb-2"
          />
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-slate-400">
              {visibleCount} of {columns.length} visible
            </span>
            <div className="flex gap-1">
              <button
                onClick={handleSelectAll}
                disabled={scopedIsEmpty}
                title={hasSearch ? "Applies to matched columns" : "Show all columns"}
                className={`text-[10px] px-1 py-0.5 rounded transition-colors ${
                  scopedIsEmpty
                    ? "text-slate-300 cursor-not-allowed"
                    : "text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                }`}
              >
                All
              </button>
              <span className="text-[10px] text-slate-300">|</span>
              <button
                onClick={handleDeselectAll}
                title="Hide all columns"
                className="text-[10px] px-1 py-0.5 rounded transition-colors text-slate-500 hover:text-slate-700 hover:bg-slate-50"
              >
                None
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable list */}
        <div
          style={{ maxHeight: MAX_LIST_HEIGHT, overflowY: "auto" }}
          className="custom-scrollbar"
        >
          {matchSet && (
            <div className="px-2 pt-2 pb-1 text-[9px] font-bold uppercase tracking-wider text-blue-600">
              Matched
            </div>
          )}

          {matchSet && matchedColumns.length === 0 && (
            <div className="px-2 py-2 text-[10px] text-slate-400 italic">
              No columns match this search.
            </div>
          )}

          {(matchSet ? matchedColumns : columns).map(name => (
            <div
              key={name}
              style={{ height: ROW_HEIGHT }}
              className={`flex items-center px-2 cursor-pointer border-b border-slate-50 select-none ${matchSet ? "bg-blue-50/40 hover:bg-blue-50" : "hover:bg-slate-50"}`}
              onClick={() => handleToggleColumn(name)}
            >
              <input
                type="checkbox"
                checked={isVisible(name)}
                onChange={() => handleToggleColumn(name)}
                className="w-3 h-3 accent-blue-600 flex-shrink-0 cursor-pointer"
                onClick={e => e.stopPropagation()}
              />
              <span
                className="text-[11px] text-slate-700 truncate ml-2"
                title={name}
              >
                {name}
              </span>
            </div>
          ))}

          {matchSet && matchedColumns.length > 0 && otherColumns.length > 0 && (
            <div className="px-2 pt-2 pb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
              Other Columns
            </div>
          )}

          {matchSet && otherColumns.map(name => (
            <div
              key={name}
              style={{ height: ROW_HEIGHT }}
              className="flex items-center px-2 hover:bg-slate-50 cursor-pointer border-b border-slate-50 select-none"
              onClick={() => handleToggleColumn(name)}
            >
              <input
                type="checkbox"
                checked={isVisible(name)}
                onChange={() => handleToggleColumn(name)}
                className="w-3 h-3 accent-blue-600 flex-shrink-0 cursor-pointer"
                onClick={e => e.stopPropagation()}
              />
              <span
                className="text-[11px] text-slate-700 truncate ml-2"
                title={name}
              >
                {name}
              </span>
            </div>
          ))}
        </div>

        {/* Footer */}
        {isCustomized && (
          <div className="px-3 py-2 border-t border-slate-100 bg-white">
            <button
              onClick={() => commit(columns)}
              className="w-full text-[10px] text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded py-1 transition-colors"
            >
              Show all columns
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default ColumnChooser;
