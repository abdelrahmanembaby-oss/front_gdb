import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { TaskDetails } from "../types/TaskDetails";

export const useSessionTasks = (
  sessionId: string | undefined,
  isStreaming: boolean,
  states?: string[] // optional array of states, e.g. ["PENDING", PROGRESS"]
) => {
  return useQuery({
    queryKey: ["session-tasks", sessionId, states],
    queryFn: async (): Promise<TaskDetails[]> => {
      if (!sessionId) return [];

      const stateParam = states?.join(",");

      const res = await api.get<TaskDetails[]>("/tasks", {
        params: {
          session_id: sessionId,
          ...(stateParam ? { states: stateParam } : {}),
        },
      });

      return res.data;
    },
    enabled: !!sessionId && !isStreaming,
    refetchInterval: 3000, // polling
  });
};
