import { useQuery } from "@tanstack/react-query";
import api from "@/axios/Axios";
import { useMemo } from "react";
import { useSessionControls } from "@/pages/Session/context/SessionContext";
import { queryKeys } from "@/utils/queryKeys";

type StorageUsageResponse = {
  // backend typically returns this
  max_storage_gb?: number;

  // depending on backend implementation, you may have either:
  total_bytes?: number; // total used (temp + permanent)
  used_bytes?: number;

  permanent_files_bytes?: number;
  temporary_files_bytes?: number;
};

export const useStorageStatus = (enabled: boolean) => {
  const { sessionId } = useSessionControls();

  const query = useQuery<StorageUsageResponse>({
    queryKey: queryKeys.storageUsage(),
    queryFn: async () => {
      const { data } = await api.get("/files/storage/usage", {
        params: { session_id: sessionId },
      });
      return data;
    },
    enabled: enabled && !!sessionId,
    refetchOnWindowFocus: false,
    staleTime: 30000,
    refetchInterval: 60000, // Poll every minute for background cleanup sync
  });

  const storageQuota = useMemo(() => {
    const gb = query.data?.max_storage_gb ?? 50;
    return gb * 1024 * 1024 * 1024; // bytes
  }, [query.data]);

  const storageUsed = useMemo(() => {
    const d = query.data;
    if (!d) return 0;

    // Prefer explicit totals if present
    if (typeof d.total_bytes === "number") return d.total_bytes;
    if (typeof d.used_bytes === "number") return d.used_bytes;

    // Fallback to sum
    const perm = typeof d.permanent_files_bytes === "number" ? d.permanent_files_bytes : 0;
    const temp = typeof d.temporary_files_bytes === "number" ? d.temporary_files_bytes : 0;
    return perm + temp;
  }, [query.data]);

  const storageFull = useMemo(() => {
    return storageUsed >= storageQuota;
  }, [storageUsed, storageQuota]);

  return {
    ...query,
    storageFull,
    storageUsed,
    storageQuota,
  };
};
