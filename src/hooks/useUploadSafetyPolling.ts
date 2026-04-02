import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useLocation, matchPath } from "react-router-dom";
import api from "../axios/Axios";
import { useDispatch } from "react-redux";
import { clearUploadSession, syncUploadTasks, handleUploadSSEEvent } from "../redux/slices/uploadThunks";
import { SSEEventType } from "../constants/sseEvents";
import { queryKeys } from "../utils/queryKeys";
import type { TaskDetails, UploadAssetStateResponse } from "../types/api.types";
import type { UploadSessionState } from "../types/upload.types";

/**
 * Safety polling hook that checks for task completion when SSE is unavailable or slow.
 * Only active during the 'processing' phase.
 */
export const useUploadSafetyPolling = (sessionId: string | undefined, uploadState: UploadSessionState) => {
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  
  // Extract session ID from path manually since hook is used outside <Routes>
  const match = matchPath({ path: "/session/:id" }, pathname);
  const currentPathSessionId = match?.params.id;
  
  // Only poll if it's the CURRENTLY ACTIVE session in the UI
  // This prevents background polling for stale/persisted sessions
  const isCurrentSession = !!sessionId && sessionId === currentPathSessionId;

  const hasActiveFiles = uploadState.fileProgresses.some(
    (f) => !["completed", "failed", "cancelled", "skipped"].includes(f.status)
  );
  const assetIds = Array.from(
    new Set(
      uploadState.fileProgresses
        .map((f) => f.assetId)
        .filter(Boolean) as string[]
    )
  );

  const isEnabled = !!sessionId &&
    isCurrentSession &&
    uploadState.localPhase === "processing" &&
    uploadState.fileProgresses.length > 0 &&
    hasActiveFiles;

  const { data, error } = useQuery({
    queryKey: ["upload-safety-polling", sessionId, assetIds],
    queryFn: async (): Promise<{ tasks: TaskDetails[]; assets: UploadAssetStateResponse["assets"] }> => {
      const assetParams = new URLSearchParams();
      assetParams.append("session_id", sessionId!);
      assetIds.forEach((assetId) => assetParams.append("asset_ids", assetId));

      const [tasksRes, assetsRes] = await Promise.all([
        api.get<TaskDetails[]>("/tasks", {
          params: {
            session_id: sessionId,
            is_toolcall: false,
          },
        }),
        api.get<UploadAssetStateResponse>("/uploads/assets-state", {
          params: assetParams,
        }),
      ]);

      return {
        tasks: tasksRes.data,
        assets: assetsRes.data.assets || [],
      };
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
      dispatch(clearUploadSession(sessionId) as any);
    }
  }, [error, sessionId]);

  useEffect(() => {
    if (data && sessionId && isEnabled) {
      dispatch(syncUploadTasks(sessionId, data.tasks) as any);
      data.assets.forEach((asset) => {
        dispatch(handleUploadSSEEvent(sessionId, {
          event_type: SSEEventType.ASSET_UPDATED,
          data: asset,
        }) as any);
      });
      // Invalidate the file catalog cache so UI reflects fresh server state
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogFiles(sessionId) });
    }
  }, [data, sessionId, isEnabled, queryClient, dispatch]);
};
