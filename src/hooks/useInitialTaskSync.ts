import { useEffect } from "react";
import { useDispatch } from "react-redux";
import api from "@/axios/Axios";
import { updateLayerProgress } from "@/redux/slices/mapSlice";
import { getBasename } from "@/utils/files";
import { encodeGdbLayerName } from "@/utils/gdb";
import { TaskStatus } from "@/constants/taskStatus";

interface TaskDetails {
  task_id: number;
  name: string;
  status: string;
  progress_percent?: number;
  progress_message?: string;
  details?: {
    filename?: string;
    layer?: string;
    asset_id?: string;
    args?: {
      asset_id?: string;
      filename?: string;
    };
  };
}

export const useInitialTaskSync = (sessionId?: string) => {
  const dispatch = useDispatch();

  useEffect(() => {
    if (!sessionId) return;

    const syncTasks = async () => {
      try {
        const { data } = await api.get<TaskDetails[]>("/tasks", {
          params: {
            session_id: sessionId,
            states: `${TaskStatus.PENDING},${TaskStatus.PROGRESS}`,
            is_toolcall: false,
          },
        });

        data.forEach((task) => {
          const assetId = task.details?.asset_id || task.details?.args?.asset_id;
          if (!assetId) return;

          if (task.name === "preprocess_asset") {
            const filename = task.details?.filename || task.details?.args?.filename || assetId;
            dispatch(
              updateLayerProgress({
                assetId,
                progress: {
                  isProcessing: true,
                  progress: task.progress_percent ?? 0,
                  message: task.progress_message || `Optimizing ${getBasename(filename)}`,
                  taskId: task.task_id,
                },
              })
            );
          } else if (task.name === "convert_to_pmtiles") {
            const filename = task.details?.filename || task.details?.args?.filename || assetId;
            const layer = task.details?.layer;
            const displayName = layer ?? getBasename(filename);
            
            dispatch(
              updateLayerProgress({
                assetId,
                progress: {
                  isProcessing: true,
                  progress: task.progress_percent ?? 0,
                  message: task.progress_message || `Converting ${displayName} to PMTiles`,
                  taskId: task.task_id,
                },
              })
            );
          }
        });
      } catch (error) {
        console.error("Failed to sync initial tasks", error);
      }
    };

    syncTasks();
  }, [sessionId, dispatch]);
};
