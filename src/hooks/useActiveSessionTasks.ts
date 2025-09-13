import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { TaskDetails } from "../types/TaskDetails";

export const useActiveSessionTasks = (sessionId: string | undefined) => {
  return useQuery({
    queryKey: ["active-tasks", sessionId],
    queryFn: async (): Promise<TaskDetails[]> => {
      if (!sessionId) return [];

      const res = await api.get<TaskDetails[]>("/tasks/active/list", {
        params: {
          session_id: sessionId,
        },
      });

      return res.data;
    },
    enabled: !!sessionId,
    refetchInterval: 5000,
  });
};
