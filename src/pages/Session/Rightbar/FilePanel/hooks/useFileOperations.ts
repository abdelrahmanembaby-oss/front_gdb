import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import api from "../../../../../axios/Axios";
import {
  closeTableForAsset,
  setIsExpanded,
  setSelectedLayers,
  updateThematicLayerConfig,
} from "../../../../../redux/slices/mapSlice";
import { assignCrs, renameAsset } from "../../../../../redux/slices/uploadThunks";
import type { SessionFile } from "../../../../../types/session.types";
import type { MapLayer, MapConfig } from "../../../../../types/map.types";
import { LayerType } from "@/constants/layerTypes";
import { queryKeys } from "@/utils/queryKeys";

export const useFileOperations = (
  sessionId: string | undefined,
  selectedLayers: MapLayer[],
  activeTableFile: SessionFile | null
) => {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();

  const invalidateFileCaches = () => {
    if (!sessionId) return;
    queryClient.invalidateQueries({ queryKey: queryKeys.allFiles(sessionId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.catalogFiles(sessionId) });
  };

  const handleDelete = async (file: SessionFile) => {
    try {
      await api.delete("/files", {
        params: { session_id: sessionId, asset_id: file.asset_id },
      });

      const wasSelected = selectedLayers.some((f) => f.assetId === file.asset_id);
      if (wasSelected) {
        const newSelectedLayers = selectedLayers.filter((f) => f.assetId !== file.asset_id);
        dispatch(setSelectedLayers(newSelectedLayers));
        dispatch(setIsExpanded(!!newSelectedLayers.length));
      }
      if (activeTableFile?.asset_id === file.asset_id) {
        dispatch(closeTableForAsset(file.asset_id));
      }

      if (sessionId) {
        for (const key of [queryKeys.allFiles(sessionId), queryKeys.catalogFiles(sessionId)]) {
          queryClient.setQueryData<SessionFile[]>(key, (old) =>
            old?.filter((f) => f.asset_id !== file.asset_id) ?? old
          );
        }
      }

      invalidateFileCaches();
      queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });

      queryClient.removeQueries({
        predicate: (query) => {
          const key = query.queryKey as string[];
          return (
            (key[0] === LayerType.RASTER || key[0] === LayerType.VECTOR) &&
            key[1] === file.asset_id &&
            key[2] === sessionId
          );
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
      await dispatch(renameAsset({ sessionId, assetId: file.asset_id, name: trimmed }) as any);

      const wasSelected = selectedLayers.some((f) => f.assetId === file.asset_id);
      if (wasSelected) {
        dispatch(
          setSelectedLayers(
            selectedLayers.map((layer) =>
              layer.assetId === file.asset_id ? { ...layer, name: trimmed } : layer
            )
          )
        );
      }

      invalidateFileCaches();
      addToast({ title: "Asset Renamed", color: "success" });
    } catch (err) {
      console.error(err);
      addToast({ title: "Failed to rename asset", color: "danger" });
    }
  };

  const handleRenameMap = async (mapConfig: MapConfig, newName: string) => {
    if (!sessionId) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      addToast({ title: "Name cannot be empty", color: "danger" });
      return;
    }
    try {
      await api.patch(
        `/visualizations/maps/config/${mapConfig.id}`,
        { name: trimmed },
        { params: { session_id: sessionId } }
      );

      // Invalidate the thematic maps query
      queryClient.invalidateQueries({ queryKey: queryKeys.thematicMaps(sessionId) });

      // Update Redux state if it's currently selected
      const isSelected = selectedLayers.some(
        (l) => l.layerType === LayerType.THEMATIC && l.mapConfig?.id === mapConfig.id
      );
      if (isSelected) {
        dispatch(
          setSelectedLayers(
            selectedLayers.map((layer) =>
              layer.layerType === LayerType.THEMATIC && layer.mapConfig?.id === mapConfig.id
                ? { ...layer, name: trimmed, mapConfig: { ...layer.mapConfig!, name: trimmed } }
                : layer
            )
          )
        );
      }

      addToast({ title: "Map Renamed", color: "success" });
    } catch (err) {
      console.error(err);
      addToast({ title: "Failed to rename map", color: "danger" });
    }
  };

  const handleAssignCrs = async (file: SessionFile, crs: string) => {
    if (!sessionId) return;
    const trimmed = crs.trim();
    if (!trimmed) {
      addToast({ title: "CRS is required", color: "danger" });
      return;
    }

    try {
      await dispatch(assignCrs({ sessionId, assetId: file.asset_id, crs: trimmed }) as any);
      invalidateFileCaches();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      addToast({
        title: typeof detail === "string" ? detail : "Failed to assign CRS",
        color: "danger",
      });
      throw err;
    }
  };

  return { handleDelete, handleRename, handleRenameMap, handleAssignCrs };
};
