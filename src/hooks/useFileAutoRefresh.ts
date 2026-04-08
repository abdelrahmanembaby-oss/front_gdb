import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { useSSE } from "./useSSE";
import { SSEEventType } from "@/constants/sseEvents";
import { TaskStatus } from "@/constants/taskStatus";
import type { SessionFile } from "@/types/session.types";
import { queryKeys } from "@/utils/queryKeys";
import { normalizeAssetUploadStatus, PROCESSING_LIKE_ASSET_STATUSES, resolveUploadFileError } from "@/utils/uploadState";
import { addToast } from "@heroui/react";
import { selectActivePanel } from "@/redux/slices/sessionSlice";

const FILE_QUERY_KEYS = (sessionId: string) => [
  queryKeys.allFiles(sessionId),
  queryKeys.catalogFiles(sessionId),
];
/**
 * Centralized hook to automatically refresh file-related data
 * when background tasks or agent actions complete.
 */
export const useFileAutoRefresh = (sessionId?: string) => {
  const queryClient = useQueryClient();
  const { subscribe } = useSSE();
  const activePanel = useSelector(selectActivePanel);

  useEffect(() => {
    if (!sessionId) return;

    const patchFileCaches = (
      updater: (file: SessionFile) => SessionFile,
    ) => {
      for (const queryKey of FILE_QUERY_KEYS(sessionId)) {
        queryClient.setQueryData<SessionFile[]>(queryKey, (old) =>
          old?.map(updater) || old
        );
      }
    };

    const invalidateFileCaches = () => {
      for (const queryKey of FILE_QUERY_KEYS(sessionId)) {
        queryClient.invalidateQueries({ queryKey });
      }
    };

    const handleSSEMessage = (msg: any) => {
      // 🚀 Real-time User-scoped events
      if (msg.event_type === SSEEventType.STORAGE_UPDATED) {
        queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
        return;
      }

      if (msg.event_type === SSEEventType.SESSION_DELETED) {
        queryClient.invalidateQueries({ queryKey: queryKeys.sessions() });
        return;
      }

      // 🚀 Global User SSE Filter for session-specific events
      if (msg.session_id !== sessionId && msg.data?.session_id !== sessionId) {
        return;
      }

      if (msg.event_type === SSEEventType.ASSET_UPDATED) {
        const asset = msg.data || {};
        const assetId = asset.asset_id || asset.id;
        if (!assetId) return;

        patchFileCaches((file) =>
          file.asset_id === assetId
            ? {
                ...file,
                status: normalizeAssetUploadStatus(asset.status, file.status as any) || file.status,
                blocking_issues: asset.blocking_issues ?? file.blocking_issues,
                metadata: asset.metadata ?? file.metadata,
              }
            : file
        );

        if (["ready", "failed", "cancelled", "action_required"].includes(asset.status)) {
          invalidateFileCaches();
          queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
          queryClient.invalidateQueries({ queryKey: queryKeys.tableRows(sessionId) });
        }
      }

      // 1. Refresh on any terminal background task state
      // This covers exports, optimizations, conversions, etc.
      if (msg.event_type === SSEEventType.TASK_STATE) {
        const task = msg.data;
        const terminalStatuses = [TaskStatus.SUCCESS, TaskStatus.FAILURE, TaskStatus.CANCELLED];
        const assetId = task?.metadata?.asset_id || task?.payload?.asset_id || task?.asset_id || task?.result?.payload?.asset_id;

        if (task?.name === "preprocess_asset" && assetId) {
          if (!terminalStatuses.includes(task.status)) {
            patchFileCaches((file) =>
              file.asset_id === assetId
                ? { ...file, status: "processing", blocking_issues: [] }
                : file
            );
          } else if (task.status === TaskStatus.SUCCESS) {
            const visibleFiles =
              queryClient.getQueryData<SessionFile[]>(queryKeys.catalogFiles(sessionId)) ||
              queryClient.getQueryData<SessionFile[]>(queryKeys.allFiles(sessionId)) ||
              [];
            const file = visibleFiles.find((f) => f.asset_id === assetId);
            const isCatalogOwned = file?.metadata?.catalog_handoff_complete === true;

            if (isCatalogOwned && activePanel !== "files") {
              addToast({
                title: "Dataset ready",
                description: `${file ? (file.display_name || file.name) : "Dataset"} is ready in Data Catalog.`,
                color: "success",
              });
            }
          } else if (task.status === TaskStatus.FAILURE || task.status === TaskStatus.CANCELLED) {
            // Eagerly patch to "failed" so "Optimizing dataset..." clears immediately
            // without waiting for the async refetch to complete.
            patchFileCaches((file) =>
              file.asset_id === assetId
                ? {
                    ...file,
                    status: "failed",
                    metadata: {
                      ...(file.metadata || {}),
                      error_message: resolveUploadFileError({
                        task,
                        metadata: file.metadata,
                        blockingIssues: file.blocking_issues,
                        fallback: task.status === TaskStatus.CANCELLED ? "Cancelled" : "Failed",
                      }),
                    },
                  }
                : file
            );
          }
        }

        if (terminalStatuses.includes(task.status)) {
          invalidateFileCaches();
          queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
          queryClient.invalidateQueries({ queryKey: queryKeys.tableRows(sessionId) });
        }
      }

      // 2. Refresh on explicit agent task completion
      // This handles cases where the agent signals it's done with a tool operation.
      if (msg.event_type === SSEEventType.AGENT_TASK_COMPLETED) {
        invalidateFileCaches();
        queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
        queryClient.invalidateQueries({ queryKey: queryKeys.tableRows(sessionId) });
      }
    };

    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [sessionId, subscribe, queryClient, activePanel]);
};
