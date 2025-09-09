import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { TaskDetails } from "../types/TaskDetails";

export const useActiveSessionTasks = (
  sessionId: string | undefined,
  isStreaming: boolean
) => {
  return useQuery({
    queryKey: ["session-tasks", sessionId],
    queryFn: async (): Promise<TaskDetails[]> => {
      if (!sessionId) return [];

      const res = await api.get<TaskDetails[]>("/tasks", {
        params: {
          session_id: sessionId,
        },
      });

      return res.data;
    },
    enabled: !!sessionId && !isStreaming,
    refetchInterval: 3000, // polling
  });
};
