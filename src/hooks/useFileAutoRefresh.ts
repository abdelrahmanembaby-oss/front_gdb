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
      // 1. Refresh on any successful background task
      // This covers exports, optimizations, conversions, etc.
      if (msg.type === SSEEventType.TASK_STATE) {
        const task = msg.data;
        if (task.status === TaskStatus.SUCCESS) {
          console.log(`[AutoRefresh] Task ${task.name} succeeded, invalidating file queries.`);
          queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
          queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
        }
      }

      // 2. Refresh on explicit agent task completion
      // This handles cases where the agent signals it's done with a tool operation.
      if (msg.type === SSEEventType.AGENT_TASK_COMPLETED) {
        console.log(`[AutoRefresh] Agent task completed, invalidating file queries.`);
        queryClient.invalidateQueries({ queryKey: ["allFiles", sessionId] });
        queryClient.invalidateQueries({ queryKey: ["storageUsage"] });
      }
    };

    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [sessionId, subscribe, queryClient]);
};
