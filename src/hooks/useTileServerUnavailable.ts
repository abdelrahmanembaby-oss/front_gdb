import {
  clearVectorLayerMetadata,
  setLayerProgress,
  setSelectedLayers,
} from "@/redux/slices/mapSlice";
import {
  getTileServerUnavailableToast,
  isTileServerUnavailable,
} from "@/utils/tileServer";
import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { useDispatch } from "react-redux";

export const useTileServerUnavailable = () => {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const lastToastRef = useRef(0);
  const TOAST_DEBOUNCE_MS = 4000;

  return useCallback(
    (error: unknown) => {
      if (!isTileServerUnavailable(error)) return false;

      const now = Date.now();
      if (now - lastToastRef.current > TOAST_DEBOUNCE_MS) {
        lastToastRef.current = now;
        addToast(getTileServerUnavailableToast());
      }
      dispatch(setSelectedLayers([]));
      dispatch(setLayerProgress({}));
      dispatch(clearVectorLayerMetadata());

      queryClient.removeQueries({ queryKey: ["vector"] });
      queryClient.removeQueries({ queryKey: ["raster"] });
      queryClient.removeQueries({ queryKey: ["thematic-tile"] });

      return true;
    },
    [dispatch, queryClient]
  );
};
