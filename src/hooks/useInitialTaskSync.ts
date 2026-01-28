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
          if ((task.name === "convert_tif_to_cog" || task.name === "standardize_raster") && task.details?.filename) {
            dispatch(
              updateLayerProgress({
                filename: task.details.filename,
                progress: {
                  isProcessing: true,
                  progress: task.progress_percent ?? 0,
                  message: task.progress_message || `Optimizing ${getBasename(task.details.filename)}`,
                  taskId: task.task_id,
                },
              })
            );
          } else if (task.name === "convert_to_pmtiles" && task.details?.filename) {
            const { filename, layer } = task.details;
            const layerKey = layer ? encodeGdbLayerName(filename, layer) : filename;
            const displayName = layer ?? getBasename(filename);
            
            dispatch(
              updateLayerProgress({
                filename: layerKey,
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
