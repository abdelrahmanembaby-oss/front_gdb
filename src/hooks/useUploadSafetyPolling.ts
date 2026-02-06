import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useLocation, matchPath } from "react-router-dom";
import api from "../axios/Axios";
import { UploadTaskManager } from "../services/UploadTaskManager";
import type { TaskDetails } from "../types/api.types";
import type { PersistedUploadState } from "../types/upload.types";

/**
 * Safety polling hook that checks for task completion when SSE is unavailable or slow.
 * Only active during the 'processing' phase.
 */
export const useUploadSafetyPolling = (sessionId: string | undefined, uploadState: PersistedUploadState) => {
  const { pathname } = useLocation();
  
  // Extract session ID from path manually since hook is used outside <Routes>
  const match = matchPath({ path: "/session/:id" }, pathname);
  const currentPathSessionId = match?.params.id;
  
  // Only poll if it's the CURRENTLY ACTIVE session in the UI
  // This prevents background polling for stale/persisted sessions
  const isCurrentSession = !!sessionId && sessionId === currentPathSessionId;

  const hasActiveFiles = uploadState.fileProgresses.some(
    (f) => !["completed", "failed", "cancelled", "skipped"].includes(f.status)
  );

  const isEnabled = !!sessionId && 
    isCurrentSession &&
    uploadState.phase === "processing" && 
    uploadState.fileProgresses.length > 0 &&
    hasActiveFiles;

  const { data, error } = useQuery({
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
    // Increased interval to 15s to reduce load
    refetchInterval: isEnabled ? 15000 : false,
    refetchOnWindowFocus: true,
    retry: (failureCount, error: any) => {
      // Don't retry if 404 - session or tasks are gone
      if (error?.response?.status === 404) return false;
      return failureCount < 3;
    }
  });

  // Auto-cleanup stale/deleted sessions from Redux
  useEffect(() => {
    if (error && (error as any)?.response?.status === 404 && sessionId) {
      console.warn(`[useUploadSafetyPolling] Session ${sessionId} not found on backend. Clearing from Redux.`);
      UploadTaskManager.instance.clear(sessionId);
    }
  }, [error, sessionId]);

  useEffect(() => {
    if (data && sessionId && isEnabled) {
      UploadTaskManager.instance.syncTasks(sessionId, data);
    }
  }, [data, sessionId, isEnabled]);
};
