import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import api from "../axios/Axios";
import { UploadTaskManager } from "../services/UploadTaskManager";
import type { TaskDetails } from "../types/api.types";

/**
 * Safety polling hook that checks for task completion when SSE is unavailable or slow.
 * Only active during the 'processing' phase.
 */
export const useUploadSafetyPolling = (sessionId: string | undefined, phase: string) => {
  const isEnabled = !!sessionId && phase === "processing";

  const { data } = useQuery({
    queryKey: ["upload-safety-polling", sessionId],
    queryFn: async (): Promise<TaskDetails[]> => {
      const res = await api.get<TaskDetails[]>("/tasks", {
        params: {
            session_id: sessionId,
            is_toolcall: false
        },
      });
      return res.data;
    },
    enabled: isEnabled,
    // Reduced from 10s to 3s for faster fallback when SSE events are dropped
    refetchInterval: isEnabled ? 3000 : false,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (data && sessionId && isEnabled) {
      UploadTaskManager.instance.syncTasks(sessionId, data);
    }
  }, [data, sessionId, isEnabled]);
};
