import { useEffect } from "react";
import api from "@/axios/Axios";
import { updateLayerProgress } from "@/redux/slices/mapSlice";
import { TaskStatus } from "@/constants/taskStatus";
import { useDispatch } from "react-redux";
import { syncUploadTasks } from "@/redux/slices/uploadThunks";

interface TaskDetails {
  task_id: string;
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
        });

        // 🔹 Sync the Upload state so the sidebar progress bar matches reality after a refresh
        dispatch(syncUploadTasks(sessionId, data) as any);
      } catch (error) {
        console.error("Failed to sync initial tasks", error);
      }
    };

    syncTasks();
  }, [sessionId]);
};
