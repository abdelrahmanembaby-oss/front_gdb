import React, { useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { Button, Input, Popover, PopoverContent, PopoverTrigger, Spinner } from "@heroui/react";
import { FaSlidersH, FaTimes } from "react-icons/fa";
import api from "@/axios/Axios";
import { updateThematicLayerConfig } from "@/redux/slices/mapSlice";
import type { MapConfig } from "@/types/map.types";
import { useQueryClient } from "@tanstack/react-query";

const COLOR_SCHEMES = [
  "YlOrRd",
  "viridis",
  "plasma",
  "magma",
  "inferno",
  "Blues",
  "Greens",
  "RdYlGn",
  "Set1",
];

const MAP_TYPES = [
  { value: "binned", label: "Binned" },
  { value: "gradient", label: "Gradient" },
  { value: "categorical", label: "Categorical" },
];

const CLASSIFICATION = [
  { value: "quantile", label: "Quantile" },
  { value: "equal_interval", label: "Equal Interval" },
  { value: "jenks", label: "Jenks" },
  { value: "stddev", label: "Std Dev" },
];

const NORMALIZE = [
  { value: "none", label: "None" },
  { value: "divide", label: "Divide By Field" },
  { value: "per_area", label: "Per Area" },
  { value: "per_length", label: "Per Length" },
];

interface ThematicStyleEditorProps {
  mapConfig: MapConfig;
  sessionId?: string;
  onSaved?: (updated: MapConfig) => void;
}

const ThematicStyleEditor: React.FC<ThematicStyleEditorProps> = ({
  mapConfig,
  sessionId,
  onSaved,
}) => {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const legendType = mapConfig.legend?.type || "binned";
  const initialBins = useMemo(() => {
    if (typeof mapConfig.num_bins === "number") return mapConfig.num_bins;
    const items = mapConfig.legend?.items;
    if (Array.isArray(items) && items.length > 1) {
      return legendType === "binned" ? items.length : items.length;
    }
    return 5;
  }, [legendType, mapConfig.num_bins, mapConfig.legend?.items]);

  const [mapType, setMapType] = useState(mapConfig.map_type || legendType);
  const [classification, setClassification] = useState(
    mapConfig.classification_method || mapConfig.legend?.classification || "quantile"
  );
  const [numBins, setNumBins] = useState(initialBins);
  const [colorScheme, setColorScheme] = useState(mapConfig.color_scheme || "YlOrRd");
  const [normalizeMode, setNormalizeMode] = useState(
    mapConfig.normalize_mode || mapConfig.legend?.normalize_mode || "none"
  );
  const [normalizeBy, setNormalizeBy] = useState(mapConfig.normalize_by || "");
  const [opacity, setOpacity] = useState<number>(mapConfig.opacity ?? 0.7);

  useEffect(() => {
    const nextLegendType = mapConfig.legend?.type || "binned";
    setMapType(mapConfig.map_type || nextLegendType);
    setClassification(mapConfig.classification_method || mapConfig.legend?.classification || "quantile");
    const items = mapConfig.legend?.items;
    const nextBins = typeof mapConfig.num_bins === "number"
      ? mapConfig.num_bins
      : (Array.isArray(items) && items.length > 1 ? items.length : 5);
    setNumBins(nextBins);
    setColorScheme(mapConfig.color_scheme || "YlOrRd");
    setNormalizeMode(mapConfig.normalize_mode || mapConfig.legend?.normalize_mode || "none");
    setNormalizeBy(mapConfig.normalize_by || "");
    setOpacity(mapConfig.opacity ?? 0.7);
  }, [
    mapConfig.id,
    mapConfig.legend,
    mapConfig.map_type,
    mapConfig.classification_method,
    mapConfig.num_bins,
    mapConfig.color_scheme,
    mapConfig.normalize_mode,
    mapConfig.normalize_by,
    mapConfig.opacity,
  ]);

  const supportsBins = mapType === "binned" || mapType === "gradient";
  const supportsClassification = supportsBins;
  const supportsNormalization = mapType !== "categorical";
  const canSave = !(supportsNormalization && normalizeMode === "divide" && !normalizeBy.trim());

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        map_type: mapType,
        color_scheme: colorScheme,
      };
      if (supportsBins) payload.num_bins = numBins;
      if (supportsClassification) payload.classification_method = classification;
      if (supportsNormalization) {
        payload.normalize_mode = normalizeMode;
        if (normalizeMode === "divide") payload.normalize_by = normalizeBy;
      } else {
        payload.normalize_mode = "none";
      }
      if (opacity !== undefined) payload.opacity = opacity;

      const { data } = await api.patch(
        `/visualizations/maps/config/${mapConfig.id}`,
        payload,
        { params: { session_id: sessionId } }
      );
      const updated = data?.maps?.[0] as MapConfig | undefined;
      if (updated) {
        dispatch(updateThematicLayerConfig({ mapId: String(updated.id), mapConfig: updated }));
        queryClient.invalidateQueries({ queryKey: ["thematicMaps", sessionId] });
        if (updated.asset_id && updated.column) {
          queryClient.invalidateQueries({
            queryKey: ["join-data", updated.asset_id, updated.column, String(updated.id)],
          });
        }
        onSaved?.(updated);
      }
      setIsOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover placement="right" isOpen={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger>
        <button
          className="p-1 hover:bg-gray-200 rounded-full transition-colors text-gray-500 hover:text-blue-600"
          title="Edit Thematic Style"
        >
          <FaSlidersH size={12} />
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="p-3 w-72 flex flex-col gap-4 bg-white">
          <div className="flex justify-between items-center border-b pb-2 mb-1">
            <h3 className="text-sm font-bold">Thematic Style</h3>
            <button
              onClick={() => setIsOpen(false)}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <FaTimes size={12} />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Map Type</label>
            <select
              className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm"
              value={mapType}
              onChange={(e) => setMapType(e.target.value)}
            >
              {MAP_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          {supportsClassification && (
            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Classification</label>
              <select
                className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm"
                value={classification}
                onChange={(e) => setClassification(e.target.value)}
              >
                {CLASSIFICATION.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
          )}

          {supportsBins && (
            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Bins</label>
              <Input
                size="sm"
                type="number"
                min={2}
                max={12}
                value={String(numBins)}
                onChange={(e) => setNumBins(Math.max(2, Math.min(12, Number(e.target.value) || 2)))}
              />
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Color Scheme</label>
            <select
              className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm"
              value={colorScheme}
              onChange={(e) => setColorScheme(e.target.value)}
            >
              {COLOR_SCHEMES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {supportsNormalization && (
            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Normalization</label>
              <select
                className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm"
                value={normalizeMode}
                onChange={(e) => setNormalizeMode(e.target.value)}
              >
                {NORMALIZE.map((n) => (
                  <option key={n.value} value={n.value}>{n.label}</option>
                ))}
              </select>
              {normalizeMode === "divide" && (
                <Input
                  size="sm"
                  placeholder="Normalize by column"
                  value={normalizeBy}
                  onChange={(e) => setNormalizeBy(e.target.value)}
                />
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Opacity</label>
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={opacity}
              onChange={(e) => setOpacity(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button size="sm" variant="flat" onPress={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" color="primary" onPress={handleSave} isDisabled={saving || !canSave}>
              {saving ? <Spinner size="sm" /> : "Update Map"}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default ThematicStyleEditor;
