import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { TaskDetails } from "../types/TaskDetails";

export const useSessionTasks = (
  sessionId: string | undefined,
  states?: string[] // optional array of states, e.g. ["PENDING", PROGRESS"]
) => {
  return useQuery({
    queryKey: ["session-tasks", sessionId, states],
    queryFn: async (): Promise<TaskDetails[]> => {
      if (!sessionId) return [];

      // Convert array of states to comma-separated string
      const stateParam = states?.join(",");

      const res = await api.get<TaskDetails[]>("/tasks", {
        params: {
          session_id: sessionId,
          ...(stateParam ? { states: stateParam } : {}),
        },
      });

      return res.data;
    },
    enabled: !!sessionId,
    refetchInterval: 3000, // optional polling
  });
};
