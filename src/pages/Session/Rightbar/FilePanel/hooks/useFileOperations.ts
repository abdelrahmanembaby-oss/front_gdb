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
import { queryKeys } from "@/utils/queryKeys";

export const useFileOperations = (
  sessionId: string | undefined,
  selectedLayers: MapLayer[]
) => {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();

  const patchFileCaches = (updater: (f: SessionFile) => SessionFile) => {
    if (!sessionId) return;
    for (const key of [queryKeys.allFiles(sessionId), queryKeys.allFilesWithAction(sessionId)]) {
      queryClient.setQueryData<SessionFile[]>(key, (old) => old?.map(updater) ?? old);
    }
  };

  const invalidateFileCaches = () => {
    if (!sessionId) return;
    queryClient.invalidateQueries({ queryKey: queryKeys.allFiles(sessionId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.allFilesWithAction(sessionId) });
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

      patchFileCaches((f) => f); // trigger map run; filter below
      if (sessionId) {
        for (const key of [queryKeys.allFiles(sessionId), queryKeys.allFilesWithAction(sessionId)]) {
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
      const res = await api.patch(
        "/files/rename",
        { asset_id: file.asset_id, name: trimmed },
        { params: { session_id: sessionId } }
      );
      const updatedName = res.data?.name || trimmed;

      patchFileCaches((f) =>
        f.asset_id === file.asset_id ? { ...f, name: updatedName } : f
      );

      const wasSelected = selectedLayers.some((f) => f.assetId === file.asset_id);
      if (wasSelected) {
        dispatch(
          setSelectedLayers(
            selectedLayers.map((layer) =>
              layer.assetId === file.asset_id ? { ...layer, name: updatedName } : layer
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

  const handleAssignCrs = async (file: SessionFile, crs: string) => {
    if (!sessionId) return;
    const trimmed = crs.trim();
    if (!trimmed) {
      addToast({ title: "CRS is required", color: "danger" });
      return;
    }

    try {
      await api.patch(
        "/files/assign-crs",
        { asset_id: file.asset_id, crs: trimmed },
        { params: { session_id: sessionId } }
      );

      patchFileCaches((f) =>
        f.asset_id === file.asset_id
          ? { ...f, status: "processing", blocking_issues: [], _assigningCrs: true }
          : f
      );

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

  return { handleDelete, handleRename, handleAssignCrs };
};
