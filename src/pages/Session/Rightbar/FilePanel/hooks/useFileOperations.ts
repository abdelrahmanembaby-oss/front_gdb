import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import api from "../../../../../axios/Axios";
import {
  setIsExpanded,
  setSelectedLayers,
} from "../../../../../redux/slices/mapSlice";
import type { SessionFile } from "../../../../../types/session.types";
import type { MapLayer } from "../../../../../types/map.types";
import { LayerType } from "@/constants/layerTypes";

export const useFileOperations = (
  sessionId: string | undefined,
  selectedLayers: MapLayer[]
) => {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();

  const handleDelete = async (file: SessionFile) => {
    try {
      await api.delete("/files", {
        params: { session_id: sessionId, asset_id: file.asset_id },
      });

      const wasSelected = selectedLayers.some((f) => f.assetId === file.asset_id);
      if (wasSelected) {
        const newSelectedLayers = selectedLayers.filter(
          (f) => f.assetId !== file.asset_id
        );
        dispatch(setSelectedLayers(newSelectedLayers));
        dispatch(setIsExpanded(!!newSelectedLayers.length));
      }

      // Optimistically update the cache to remove the deleted logical asset
      queryClient.setQueryData<SessionFile[]>(
        ["allFiles", sessionId],
        (old) => {
          if (!old) return old;
          return old.filter((f) => f.asset_id !== file.asset_id);
        }
      );

      // Still invalidate to ensure we are in sync with server
      queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });

      queryClient.removeQueries({
        predicate: (query) => {
          const key = query.queryKey as string[];
          const typeMatch =
            key[0] === LayerType.RASTER || key[0] === LayerType.VECTOR;
          // Matches by assetId
          const assetMatch = key[1] === file.asset_id;
          const sessionMatch = key[2] === sessionId;
          return typeMatch && assetMatch && sessionMatch;
        },
      });

      addToast({ title: "Asset Deleted", color: "success" });
    } catch (err) {
      console.error(err);
      addToast({ title: "Failed to delete asset", color: "danger" });
    }
  };

  const handleRename = async (file: SessionFile, newName: string) => {
    if (!sessionId) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      addToast({ title: "Name cannot be empty", color: "danger" });
      return;
    }
    try {
      const res = await api.patch(
        "/files/rename",
        { asset_id: file.asset_id, name: trimmed },
        { params: { session_id: sessionId } }
      );
      const updatedName = res.data?.name || trimmed;

      queryClient.setQueryData<SessionFile[]>(
        ["allFiles", sessionId],
        (old) => {
          if (!old) return old;
          return old.map((f) =>
            f.asset_id === file.asset_id ? { ...f, name: updatedName } : f
          );
        }
      );

      const wasSelected = selectedLayers.some((f) => f.assetId === file.asset_id);
      if (wasSelected) {
        const updatedLayers = selectedLayers.map((layer) =>
          layer.assetId === file.asset_id ? { ...layer, name: updatedName } : layer
        );
        dispatch(setSelectedLayers(updatedLayers));
      }

      queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });

      addToast({ title: "Asset Renamed", color: "success" });
    } catch (err) {
      console.error(err);
      addToast({ title: "Failed to rename asset", color: "danger" });
    }
  };

  const handleResetView = async (file: SessionFile) => {
    if (!sessionId) return;
    try {
      const res = await api.post("/files/reset-view", null, {
        params: { session_id: sessionId, asset_id: file.asset_id },
      });
      const updatedName = res.data?.name || file.name;
      queryClient.setQueryData<SessionFile[]>(
        ["allFiles", sessionId],
        (old) => {
          if (!old) return old;
          return old.map((f) =>
            f.asset_id === file.asset_id
              ? { ...f, name: updatedName, metadata: { ...f.metadata, resolved_sql: undefined } }
              : f
          );
        }
      );
      queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["tableRows", sessionId, file.asset_id] });
      addToast({ title: "Reset to original", color: "success" });
    } catch (err) {
      console.error(err);
      addToast({ title: "Failed to reset dataset", color: "danger" });
    }
  };

  return { handleDelete, handleRename, handleResetView };
};
