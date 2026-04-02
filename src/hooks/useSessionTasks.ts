import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { TaskDetails } from "../types/api.types";

export const useSessionTasks = (
  sessionId: string | undefined,
  states: string[] = [],
  isToolcall: boolean = true, // default to true
  refetchInterval?: number | false
) => {
  return useQuery({
    queryKey: ["session-tasks", sessionId, states, isToolcall],
    queryFn: async (): Promise<TaskDetails[]> => {
      if (!sessionId) return [];

      const stateParam = states.length > 0 ? states.join(",") : undefined;

      const res = await api.get<TaskDetails[]>("/tasks", {
        params: {
          session_id: sessionId,
          is_toolcall: isToolcall, // include is_toolcall in request
          ...(stateParam ? { states: stateParam } : {}),
        },
      });

      return res.data;
    },
    enabled: !!sessionId,
    refetchInterval,
  });
};
