import React, { useCallback, useMemo, useState } from "react";
import { Button } from "@heroui/react";

export interface AttributeRuleInput {
  field: string;
  op: string;
  value: unknown;
}

interface AttributeSelectPanelProps {
  columns: string[];
  schema?: Record<string, unknown> | Array<{ name: string; type: string }>;
  assetId?: string;
  sessionId?: string;
  initialRules?: AttributeRuleInput[];
  onApply: (rules: AttributeRuleInput[]) => void;
  onClose: () => void;
}

type ColumnKind = "text" | "number" | "boolean" | "datetime" | "other";

interface RuleDraft {
  field: string;
  op: string;
  value: string;
  valueTo: string;
}

const OP_LABELS: Record<string, string> = {
  eq: "=",
  neq: "!=",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  between: "between",
  contains: "contains",
  starts_with: "starts with",
  ends_with: "ends with",
  in: "in",
  is_null: "is null",
  is_not_null: "is not null",
  is_empty: "is empty",
  is_not_empty: "is not empty",
};

const OPS_BY_KIND: Record<ColumnKind, string[]> = {
  text: ["eq", "neq", "contains", "starts_with", "ends_with", "in", "is_null", "is_not_null", "is_empty", "is_not_empty"],
  number: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "in", "is_null", "is_not_null"],
  boolean: ["eq", "neq", "in", "is_null", "is_not_null"],
  datetime: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "in", "is_null", "is_not_null"],
  other: ["eq", "neq", "contains", "in", "is_null", "is_not_null"],
};

const OP_WITHOUT_VALUE = new Set(["is_null", "is_not_null", "is_empty", "is_not_empty"]);

const classifyDuckdbType = (rawType: string | undefined): ColumnKind => {
  const t = (rawType || "").toUpperCase();
  if (/(BOOL|BOOLEAN)/.test(t)) return "boolean";
  if (/(TINYINT|SMALLINT|INTEGER|BIGINT|UINTEGER|UBIGINT|UTINYINT|USMALLINT|REAL|DOUBLE|DECIMAL|NUMERIC|HUGEINT)/.test(t)) return "number";
  if (/(DATE|TIME|TIMESTAMP|INTERVAL)/.test(t)) return "datetime";
  if (/(VARCHAR|TEXT|CHAR|STRING|JSON)/.test(t)) return "text";
  return "other";
};

const parseBoolean = (value: string): boolean => {
  const v = value.trim().toLowerCase();
  if (["true", "1", "yes", "y", "t"].includes(v)) return true;
  if (["false", "0", "no", "n", "f"].includes(v)) return false;
  throw new Error("Use true/false for boolean values");
};

const AttributeSelectPanel: React.FC<AttributeSelectPanelProps> = ({
  columns,
  schema,
  assetId,
  sessionId,
  initialRules = [],
  onApply,
  onClose,
}) => {
  const emptyRule: RuleDraft = { field: "", op: "eq", value: "", valueTo: "" };
  const [rules, setRules] = useState<RuleDraft[]>([emptyRule]);
  const [error, setError] = useState<string | null>(null);

  const schemaTypeMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (!schema) return map;
    if (Array.isArray(schema)) {
      schema.forEach((item) => {
        if (!item?.name) return;
        map[item.name] = String(item.type || "");
      });
      return map;
    }
    Object.entries(schema).forEach(([name, type]) => {
      map[name] = String(type || "");
    });
    return map;
  }, [schema]);

  const getKindForField = useCallback((field: string): ColumnKind => {
    const rawType = schemaTypeMap[field];
    return classifyDuckdbType(rawType);
  }, [schemaTypeMap]);

  React.useEffect(() => {
    if (initialRules.length > 0) {
      setRules(
        initialRules.map((rule) => {
          if (rule.op === "between" && Array.isArray(rule.value) && rule.value.length === 2) {
            return {
              field: rule.field,
              op: rule.op,
              value: String(rule.value[0] ?? ""),
              valueTo: String(rule.value[1] ?? ""),
            };
          }
          if (rule.op === "in" && Array.isArray(rule.value)) {
            return {
              field: rule.field,
              op: rule.op,
              value: rule.value.map((v) => String(v)).join(","),
              valueTo: "",
            };
          }
          return {
            field: rule.field,
            op: rule.op,
            value: OP_WITHOUT_VALUE.has(rule.op) ? "" : String(rule.value ?? ""),
            valueTo: "",
          };
        })
      );
      return;
    }
    setRules([emptyRule]);
  }, [initialRules]);

  const canApply = useMemo(() => {
    if (!assetId || !sessionId) return false;
    return rules.every((r) => {
      if (!r.field || !r.op) return false;
      if (OP_WITHOUT_VALUE.has(r.op)) return true;
      if (r.op === "between") return r.value.trim().length > 0 && r.valueTo.trim().length > 0;
      return r.value.trim().length > 0;
    });
  }, [assetId, sessionId, rules]);

  const castByKind = useCallback((raw: string, kind: ColumnKind) => {
    const trimmed = raw.trim();
    if (kind === "number") {
      const asNum = Number(trimmed);
      if (!Number.isFinite(asNum)) throw new Error(`Invalid number: ${trimmed}`);
      return asNum;
    }
    if (kind === "boolean") {
      return parseBoolean(trimmed);
    }
    if (kind === "datetime") {
      if (!trimmed) throw new Error("Date/time value is required");
      const t = Date.parse(trimmed);
      if (Number.isNaN(t)) throw new Error(`Invalid date/time: ${trimmed}`);
      return trimmed;
    }
    return trimmed;
  }, []);

  const applySelection = useCallback(async () => {
    if (!canApply || !assetId || !sessionId) return;
    try {
      setError(null);
      const typedRules = rules.map((rule, idx) => {
        const kind = getKindForField(rule.field);
        if (OP_WITHOUT_VALUE.has(rule.op)) {
          return { field: rule.field, op: rule.op, value: null };
        }
        if (rule.op === "between") {
          const v1 = castByKind(rule.value, kind);
          const v2 = castByKind(rule.valueTo, kind);
          return { field: rule.field, op: rule.op, value: [v1, v2] };
        }
        if (rule.op === "in") {
          const values = rule.value
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean);
          if (values.length === 0) {
            throw new Error(`Rule ${idx + 1}: provide comma-separated values`);
          }
          return { field: rule.field, op: rule.op, value: values.map((v) => castByKind(v, kind)) };
        }
        return { field: rule.field, op: rule.op, value: castByKind(rule.value, kind) };
      });
      onApply(typedRules);
    } catch (err: any) {
      setError(err?.message || "Invalid filter value");
    }
  }, [canApply, assetId, sessionId, rules, onApply, getKindForField, castByKind]);

  return (
    <div className="px-4 py-3 border-b border-slate-200 bg-white">
      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">
        Select By Attribute (AND)
      </div>
      <div className="space-y-2">
        {rules.map((rule, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <select
              className="h-7 text-[11px] border border-slate-200 rounded px-2 bg-white"
              value={rule.field}
              onChange={(e) => {
                const next = [...rules];
                const field = e.target.value;
                const kind = getKindForField(field);
                const allowedOps = OPS_BY_KIND[kind];
                const currentOp = next[idx].op;
                next[idx] = {
                  ...next[idx],
                  field,
                  op: allowedOps.includes(currentOp) ? currentOp : allowedOps[0],
                  value: "",
                  valueTo: "",
                };
                setRules(next);
              }}
            >
              <option value="">Field</option>
              {columns.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              className="h-7 text-[11px] border border-slate-200 rounded px-2 bg-white"
              value={rule.op}
              onChange={(e) => {
                const next = [...rules];
                next[idx] = { ...next[idx], op: e.target.value, value: "", valueTo: "" };
                setRules(next);
              }}
            >
              {OPS_BY_KIND[getKindForField(rule.field)].map((op) => (
                <option key={op} value={op}>{OP_LABELS[op] ?? op}</option>
              ))}
            </select>
            {OP_WITHOUT_VALUE.has(rule.op) ? (
              <div className="h-7 text-[11px] px-2 bg-slate-50 border border-slate-200 rounded flex items-center text-slate-500 flex-1">
                No value required
              </div>
            ) : rule.op === "between" ? (
              <>
                <input
                  className="h-7 text-[11px] border border-slate-200 rounded px-2 bg-white flex-1"
                  placeholder="from"
                  value={rule.value}
                  onChange={(e) => {
                    const next = [...rules];
                    next[idx] = { ...next[idx], value: e.target.value };
                    setRules(next);
                  }}
                />
                <input
                  className="h-7 text-[11px] border border-slate-200 rounded px-2 bg-white flex-1"
                  placeholder="to"
                  value={rule.valueTo}
                  onChange={(e) => {
                    const next = [...rules];
                    next[idx] = { ...next[idx], valueTo: e.target.value };
                    setRules(next);
                  }}
                />
              </>
            ) : getKindForField(rule.field) === "boolean" && (rule.op === "eq" || rule.op === "neq") ? (
              <select
                className="h-7 text-[11px] border border-slate-200 rounded px-2 bg-white flex-1"
                value={rule.value}
                onChange={(e) => {
                  const next = [...rules];
                  next[idx] = { ...next[idx], value: e.target.value };
                  setRules(next);
                }}
              >
                <option value="">Value</option>
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            ) : (
              <input
                className="h-7 text-[11px] border border-slate-200 rounded px-2 bg-white flex-1"
                placeholder={rule.op === "in" ? "a,b,c" : "value"}
                value={rule.value}
                onChange={(e) => {
                  const next = [...rules];
                  next[idx] = { ...next[idx], value: e.target.value };
                  setRules(next);
                }}
              />
            )}
            {rules.length > 1 && (
              <Button
                size="sm"
                variant="flat"
                className="h-7 text-[10px] px-2"
                onPress={() => {
                  const next = rules.filter((_, i) => i !== idx);
                  setRules(next);
                }}
              >
                Remove
              </Button>
            )}
          </div>
        ))}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="flat"
            className="h-7 text-[10px] px-2"
            onPress={() => {
              if (rules.length >= 3) return;
              setRules([...rules, { field: "", op: "eq", value: "" }]);
            }}
          >
            Add Rule
          </Button>
          <Button
            size="sm"
            color="primary"
            className="h-7 text-[10px] px-2"
            isDisabled={!canApply}
            onPress={applySelection}
          >
            Apply Selection
          </Button>
          <Button
            size="sm"
            variant="flat"
            className="h-7 text-[10px] px-2"
            onPress={onClose}
          >
            Close
          </Button>
          {error && (
            <span className="text-[11px] text-red-600">{error}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default AttributeSelectPanel;
