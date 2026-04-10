import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Button, Popover, PopoverContent, PopoverTrigger, Spinner, addToast } from "@heroui/react";
import { FaSlidersH, FaTimes } from "react-icons/fa";
import api from "@/axios/Axios";
import { updateThematicLayerConfig, setThematicLoading, selectThematicIsLoading } from "@/redux/slices/mapSlice";
import type { MapConfig } from "@/types/map.types";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/utils/queryKeys";

const COLOR_SCHEMES = [
  { value: "YlOrRd", label: "YlOrRd" },
  { value: "Viridis", label: "Viridis" },
  { value: "Plasma", label: "Plasma" },
  { value: "Magma", label: "Magma" },
  { value: "Inferno", label: "Inferno" },
  { value: "Blues", label: "Blues" },
  { value: "Greens", label: "Greens" },
  { value: "RdYlGn", label: "RdYlGn" },
  { value: "Set1", label: "Set1" },
];

const CANONICAL_COLOR_SCHEMES: Record<string, string> = {
  ylorrd: "YlOrRd",
  viridis: "Viridis",
  plasma: "Plasma",
  magma: "Magma",
  inferno: "Inferno",
  blues: "Blues",
  greens: "Greens",
  rdylgn: "RdYlGn",
  set1: "Set1",
};

const normalizeColorScheme = (scheme?: string) => {
  const raw = (scheme || "").trim();
  if (!raw) return "YlOrRd";
  return CANONICAL_COLOR_SCHEMES[raw.toLowerCase()] || raw;
};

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
  const isBackgroundLoading = useSelector(selectThematicIsLoading(String(mapConfig.id)));

  const [colorScheme, setColorScheme] = useState(normalizeColorScheme(mapConfig.color_scheme));
  const [opacity, setOpacity] = useState<number>(mapConfig.opacity ?? 0.7);

  useEffect(() => {
    setColorScheme(normalizeColorScheme(mapConfig.color_scheme));
    setOpacity(mapConfig.opacity ?? 0.7);
  }, [
    mapConfig.id,
    mapConfig.color_scheme,
    mapConfig.opacity,
  ]);

  const handleSave = async () => {
    setSaving(true);
    const mapIdStr = String(mapConfig.id);
    try {
      const payload: Record<string, any> = {
        color_scheme: colorScheme,
        opacity: opacity,
      };

      // Set global loading state for this map in Redux
      dispatch(setThematicLoading({ mapId: mapIdStr, isLoading: true }));

      await api.patch(
        `/visualizations/maps/config/${mapConfig.id}`,
        payload,
        { params: { session_id: sessionId } }
      );

      // We don't update the Redux config immediately anymore because we wait for the background task
      // But we show a notification
      addToast({
        title: "Updating map style...",
        description: "This may take a moment for large datasets. We'll notify you when it's ready.",
        color: "primary",
      });

      setIsOpen(false);
    } catch (err) {
      console.error("Failed to trigger thematic update:", err);
      dispatch(setThematicLoading({ mapId: mapIdStr, isLoading: false }));
      addToast({
        title: "Update failed",
        description: "Could not start the map style update. Please try again.",
        color: "danger",
      });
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
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Color Scheme</label>
            <select
              className="w-full rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm"
              value={colorScheme}
              onChange={(e) => setColorScheme(e.target.value)}
            >
              {COLOR_SCHEMES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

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
            <Button 
              size="sm" 
              color="primary" 
              onPress={handleSave} 
              isDisabled={saving || isBackgroundLoading}
            >
              {(saving || isBackgroundLoading) ? <Spinner size="sm" color="white" /> : "Update Map"}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default ThematicStyleEditor;
