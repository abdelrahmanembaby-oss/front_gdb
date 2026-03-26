import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSSE } from "./useSSE";
import { SSEEventType } from "@/constants/sseEvents";
import { TaskStatus } from "@/constants/taskStatus";

/**
 * Centralized hook to automatically refresh file-related data
 * when background tasks or agent actions complete.
 */
export const useFileAutoRefresh = (sessionId?: string) => {
  const queryClient = useQueryClient();
  const { subscribe } = useSSE();

  useEffect(() => {
    if (!sessionId) return;

    const handleSSEMessage = (msg: any) => {
      // 🚀 Global User SSE Filter
      if (msg.session_id !== sessionId && msg.data?.session_id !== sessionId) {
        return;
      }

      // 1. Refresh on any terminal background task state
      // This covers exports, optimizations, conversions, etc.
      if (msg.event_type === SSEEventType.TASK_STATE) {
        const task = msg.data;
        const terminalStatuses = [TaskStatus.SUCCESS, TaskStatus.FAILURE, TaskStatus.CANCELLED];
        
        if (terminalStatuses.includes(task.status)) {
          queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
          queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
          queryClient.invalidateQueries({ queryKey: ["tableRows", sessionId] });
        }
      }

      // 2. Refresh on explicit agent task completion
      // This handles cases where the agent signals it's done with a tool operation.
      if (msg.event_type === SSEEventType.AGENT_TASK_COMPLETED) {
        queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
        queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
        queryClient.invalidateQueries({ queryKey: ["tableRows", sessionId] });
      }
    };

    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [sessionId, subscribe, queryClient]);
};
