import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Button, Popover, PopoverTrigger, PopoverContent } from "@heroui/react";
import { FaColumns, FaChevronRight, FaChevronDown } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import {
  selectColumnVisibility,
  setColumnVisibility,
  resetColumnVisibility,
} from "@/redux/slices/mapSlice";
import { useColumnGroups } from "./useColumnGroups";

interface ColumnChooserProps {
  columns: string[];
  assetId: string;
}

const LS_KEY = (assetId: string) => `griidai_col_vis_${assetId}`;
const ROW_HEIGHT = 28;
const MAX_LIST_HEIGHT = 380;

type ListItem =
  | { kind: "group-header"; prefix: string; count: number; visible: number; collapsed: boolean }
  | { kind: "column"; name: string; checked: boolean; groupPrefix?: string };

const ColumnChooser: React.FC<ColumnChooserProps> = ({ columns, assetId }) => {
  const dispatch = useDispatch();
  const columnVisibility = useSelector(selectColumnVisibility);
  const { groups, ungrouped } = useColumnGroups(columns);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const initializedRef = useRef(false);

  // Collapse all groups by default once groups are first known
  useEffect(() => {
    if (!initializedRef.current && groups.length > 0) {
      initializedRef.current = true;
      setCollapsedGroups(new Set(groups.map(g => g.prefix)));
    }
  }, [groups]);
  const searchRef = useRef<HTMLInputElement>(null);

  const visibleSet = useMemo<Set<string> | null>(() => {
    const vis = columnVisibility[assetId];
    if (!vis || vis.length === 0) return null;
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
      if (valid.length > 0 && valid.length < columns.length) {
        dispatch(setColumnVisibility({ assetId, visibleColumns: valid }));
      }
    } catch {
      // ignore malformed localStorage
    }
  }, [assetId, columns.length, dispatch]);

  const searchLower = useMemo(() => search.toLowerCase(), [search]);

  const flatItems = useMemo<ListItem[]>(() => {
    if (searchLower) {
      const items: ListItem[] = [];
      for (const group of groups) {
        const matching = group.columns.filter(c => c.toLowerCase().includes(searchLower));
        if (matching.length === 0) continue;
        const visCount = matching.filter(isVisible).length;
        items.push({
          kind: "group-header",
          prefix: group.prefix,
          count: matching.length,
          visible: visCount,
          collapsed: false,
        });
        for (const col of matching) {
          items.push({ kind: "column", name: col, checked: isVisible(col), groupPrefix: group.prefix });
        }
      }
      const matchingUngrouped = ungrouped.filter(c => c.toLowerCase().includes(searchLower));
      for (const col of matchingUngrouped) {
        items.push({ kind: "column", name: col, checked: isVisible(col) });
      }
      return items;
    }

    const items: ListItem[] = [];
    for (const group of groups) {
      const visCount = group.columns.filter(isVisible).length;
      const collapsed = collapsedGroups.has(group.prefix);
      items.push({
        kind: "group-header",
        prefix: group.prefix,
        count: group.columns.length,
        visible: visCount,
        collapsed,
      });
      if (!collapsed) {
        for (const col of group.columns) {
          items.push({ kind: "column", name: col, checked: isVisible(col), groupPrefix: group.prefix });
        }
      }
    }
    for (const col of ungrouped) {
      items.push({ kind: "column", name: col, checked: isVisible(col) });
    }
    return items;
  }, [groups, ungrouped, collapsedGroups, searchLower, isVisible]);

  // Auto-focus search on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchRef.current?.focus(), 50);
    } else {
      setSearch("");
    }
  }, [isOpen]);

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

  const handleGroupToggle = useCallback(
    (prefix: string, groupCols: string[], forceOn?: boolean) => {
      const current = visibleSet ?? new Set(columns);
      const groupSet = new Set(groupCols);
      const allVisible = groupCols.every(c => current.has(c));
      const next = new Set(current);
      if (forceOn !== undefined ? !forceOn : allVisible) {
        // deselect group — but keep at least 1 visible total
        for (const c of groupSet) next.delete(c);
        if (next.size === 0) next.add(groupCols[0]);
      } else {
        for (const c of groupSet) next.add(c);
      }
      commit(Array.from(next));
    },
    [visibleSet, columns, commit]
  );

  const scopedColumns = useMemo(() => {
    if (!searchLower) return columns;
    return columns.filter(c => c.toLowerCase().includes(searchLower));
  }, [columns, searchLower]);

  const handleSelectAll = useCallback(() => {
    const current = visibleSet ?? new Set(columns);
    const next = new Set(current);
    for (const c of scopedColumns) next.add(c);
    commit(Array.from(next));
  }, [visibleSet, columns, scopedColumns, commit]);

  const handleDeselectAll = useCallback(() => {
    const current = visibleSet ?? new Set(columns);
    const next = new Set(current);
    for (const c of scopedColumns) next.delete(c);
    if (next.size === 0) {
      // Keep first column visible at minimum
      next.add(columns[0]);
    }
    commit(Array.from(next));
  }, [visibleSet, columns, scopedColumns, commit]);

  const handleReset = useCallback(() => {
    dispatch(resetColumnVisibility({ assetId }));
    localStorage.removeItem(LS_KEY(assetId));
  }, [assetId, dispatch]);

  const toggleGroupCollapse = useCallback((prefix: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(prefix)) {
        next.delete(prefix);
      } else {
        next.add(prefix);
      }
      return next;
    });
  }, []);

  const isCustomized = visibleSet !== null && visibleSet.size < columns.length;

  return (
    <Popover
      placement="bottom-start"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      shouldCloseOnBlur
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
                className="text-[10px] text-blue-600 hover:text-blue-700 px-1 py-0.5 rounded hover:bg-blue-50 transition-colors"
              >
                All
              </button>
              <span className="text-[10px] text-slate-300">|</span>
              <button
                onClick={handleDeselectAll}
                className="text-[10px] text-slate-500 hover:text-slate-700 px-1 py-0.5 rounded hover:bg-slate-50 transition-colors"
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
          {flatItems.map(item => {
            if (item.kind === "group-header") {
              const groupCols = groups.find(g => g.prefix === item.prefix)?.columns ?? [];
              const allOn = item.visible === item.count;
              const someOn = item.visible > 0 && !allOn;
              return (
                <div
                  key={`group-${item.prefix}`}
                  style={{ height: ROW_HEIGHT }}
                  className="flex items-center px-2 bg-slate-50 border-b border-slate-100 select-none"
                >
                  <button
                    onClick={() => toggleGroupCollapse(item.prefix)}
                    className="mr-1 text-slate-400 hover:text-slate-600 flex-shrink-0"
                  >
                    {item.collapsed ? <FaChevronRight size={8} /> : <FaChevronDown size={8} />}
                  </button>
                  <input
                    type="checkbox"
                    checked={allOn}
                    ref={el => { if (el) el.indeterminate = someOn; }}
                    onChange={() => handleGroupToggle(item.prefix, groupCols)}
                    className="w-3 h-3 mr-2 accent-blue-600 flex-shrink-0 cursor-pointer"
                  />
                  <span className="text-[10px] font-semibold text-slate-600 truncate flex-1">
                    {item.prefix}_*
                  </span>
                  <span className="text-[9px] text-slate-400 flex-shrink-0 ml-1">
                    {item.visible}/{item.count}
                  </span>
                </div>
              );
            }

            const isGrouped = !!item.groupPrefix;
            return (
              <div
                key={item.name}
                style={{ height: ROW_HEIGHT }}
                className="flex items-center px-2 hover:bg-slate-50 cursor-pointer border-b border-slate-50 select-none"
                onClick={() => handleToggleColumn(item.name)}
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => handleToggleColumn(item.name)}
                  className="w-3 h-3 accent-blue-600 flex-shrink-0 cursor-pointer"
                  onClick={e => e.stopPropagation()}
                />
                <span
                  className={`text-[11px] text-slate-700 truncate ml-2 ${isGrouped ? "pl-3" : ""}`}
                  title={item.name}
                >
                  {item.name}
                </span>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        {isCustomized && (
          <div className="px-3 py-2 border-t border-slate-100 bg-white">
            <button
              onClick={handleReset}
              className="w-full text-[10px] text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded py-1 transition-colors"
            >
              Reset to default (show all)
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default ColumnChooser;
