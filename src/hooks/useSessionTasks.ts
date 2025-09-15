import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { TaskDetails } from "../types/TaskDetails";

export const useSessionTasks = (
  sessionId: string | undefined,
  states: string[] = []
) => {
  return useQuery({
    queryKey: ["session-tasks", sessionId, states],
    queryFn: async (): Promise<TaskDetails[]> => {
      if (!sessionId) return [];

      const stateParam = states.length > 0 ? states.join(",") : undefined;

      const res = await api.get<TaskDetails[]>("/tasks", {
        params: {
          session_id: sessionId,
          ...(stateParam ? { states: stateParam } : {}),
        },
      });
      return res.data;
    },
    enabled: !!sessionId,
  });
};
