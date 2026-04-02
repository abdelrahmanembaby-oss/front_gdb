import React, { useCallback, useMemo, useState } from "react";
import { Button } from "@heroui/react";
import api from "@/axios/Axios";

interface AttributeSelectPanelProps {
  columns: string[];
  assetId?: string;
  sessionId?: string;
  onSelected: (fids: string[]) => void;
  onClose: () => void;
}

const OP_OPTIONS = [
  { value: "eq", label: "=" },
  { value: "neq", label: "!=" },
  { value: "gt", label: ">" },
  { value: "gte", label: ">=" },
  { value: "lt", label: "<" },
  { value: "lte", label: "<=" },
  { value: "contains", label: "contains" },
  { value: "in", label: "in" },
];

const AttributeSelectPanel: React.FC<AttributeSelectPanelProps> = ({
  columns,
  assetId,
  sessionId,
  onSelected,
  onClose,
}) => {
  const [rules, setRules] = useState<Array<{ field: string; op: string; value: string }>>([
    { field: "", op: "eq", value: "" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canApply = useMemo(() => {
    return !!assetId && !!sessionId && rules.every(r => r.field && r.op && r.value.trim().length > 0);
  }, [assetId, sessionId, rules]);

  const applySelection = useCallback(async () => {
    if (!canApply || !assetId || !sessionId) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post<{ fids: string[] }>("/files/feature_ids", {
        asset_id: assetId,
        rules: rules.map(r => ({ field: r.field, op: r.op, value: r.value })),
        limit: 10000,
      }, { params: { session_id: sessionId } });
      onSelected(Array.isArray(data?.fids) ? data.fids : []);
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Failed to select by attribute");
    } finally {
      setBusy(false);
    }
  }, [canApply, assetId, sessionId, rules, onSelected]);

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
                next[idx] = { ...next[idx], field: e.target.value };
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
                next[idx] = { ...next[idx], op: e.target.value };
                setRules(next);
              }}
            >
              {OP_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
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
            isDisabled={!canApply || busy}
            onPress={applySelection}
          >
            {busy ? "Selecting..." : "Select"}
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
