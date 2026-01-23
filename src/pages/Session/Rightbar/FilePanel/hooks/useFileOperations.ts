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
import { getBasename } from "../../../../../utils/files";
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
        params: { session_id: sessionId, filename: file.name },
      });

      const wasSelected = selectedLayers.some((f) => f.name === file.name);
      if (wasSelected) {
        const newSelectedLayers = selectedLayers.filter(
          (f) => f.name !== file.name
        );
        dispatch(setSelectedLayers(newSelectedLayers));
        dispatch(setIsExpanded(!!newSelectedLayers.length));
      }

      // Optimistically update the cache to remove the deleted file and all its sidecars
      queryClient.setQueryData<SessionFile[]>(
        ["allFiles", sessionId],
        (old) => {
          if (!old) return old;
          
          // Find the base name of the file being deleted
          const targetBase = getBasename(file.name).toLowerCase();
          const targetStem = targetBase.replace(/\.[^.]+$/, "");
          
          return old.filter((f) => {
            const currentBase = getBasename(f.name).toLowerCase();
            const currentStem = currentBase.replace(/\.[^.]+$/, "");
            
            // If they share the same stem, it's likely a sidecar or the file itself
            // This matches the format-aware deletion logic in the backend
            return currentStem !== targetStem;
          });
        }
      );

      // Still invalidate to ensure we are in sync with server
      queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });

      queryClient.removeQueries({
        predicate: (query) => {
          const key = query.queryKey as string[];
          const typeMatch =
            key[0] === LayerType.RASTER || key[0] === LayerType.VECTOR;
          const nameMatch = key[1] === file.name;
          const sessionMatch = key[2] === sessionId;
          return typeMatch && nameMatch && sessionMatch;
        },
      });

      addToast({ title: "File Deleted", color: "success" });
    } catch (err) {
      console.error(err);
      addToast({ title: "Failed to delete file", color: "danger" });
    }
  };

  const handleMakePermanent = async (file: SessionFile) => {
    try {
      const res = await api.patch(
        "/files/tmp/make-permanent",
        { filename: file.name },
        { params: { session_id: sessionId } }
      );

      const { moved, skipped } = res.data;

      if (moved) {
        addToast({
          title: `${getBasename(file.name)} made permanent`,
          color: "success",
        });

        queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
      }

      if (skipped && skipped.includes(file.name)) {
        addToast({
          title: `Failed to move ${file.name}`,
          color: "danger",
        });
      }
    } catch (err) {
      console.error(err);
      addToast({ title: `Failed to move ${file.name}`, color: "danger" });
    }
  };

  return { handleDelete, handleMakePermanent };
};
