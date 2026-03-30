import { useMemo } from "react";

export interface ColumnGroup {
  prefix: string;
  columns: string[];
}

export interface GroupedColumns {
  groups: ColumnGroup[];
  ungrouped: string[];
}

const MIN_GROUP_SIZE = 3;

export function useColumnGroups(columns: string[]): GroupedColumns {
  return useMemo(() => {
    const prefixMap = new Map<string, string[]>();

    for (const col of columns) {
      const underscoreIdx = col.indexOf("_");
      if (underscoreIdx > 0) {
        const prefix = col.slice(0, underscoreIdx);
        const existing = prefixMap.get(prefix);
        if (existing) {
          existing.push(col);
        } else {
          prefixMap.set(prefix, [col]);
        }
      }
    }

    const groupPrefixes = new Set<string>();
    const groups: ColumnGroup[] = [];

    for (const [prefix, cols] of prefixMap.entries()) {
      if (cols.length >= MIN_GROUP_SIZE) {
        groups.push({ prefix, columns: cols });
        for (const c of cols) groupPrefixes.add(c);
      }
    }

    groups.sort((a, b) => a.prefix.localeCompare(b.prefix));

    const ungrouped = columns.filter(c => !groupPrefixes.has(c));

    return { groups, ungrouped };
  }, [columns]);
}
