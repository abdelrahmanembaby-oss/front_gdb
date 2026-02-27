import { useQuery } from "@tanstack/react-query";
import api from "@/axios/Axios";
import { useMemo } from "react";

export const useStorageStatus = (enabled: boolean) => {
  const query = useQuery({
    queryKey: ["storageUsage"],
    queryFn: async () => {
      const { data } = await api.get("/files/storage/usage");
      return data;
    },
    enabled,
    refetchOnWindowFocus: false,
    staleTime: 30000,
  });

  const storageFull = useMemo(() => {
    if (!query.data) return false;

    const limitBytes =
      query.data.max_storage_gb * 1024 * 1024 * 1024;

    return query.data.total_bytes >= limitBytes;
  }, [query.data]);

  return {
    ...query,
    storageFull,
  };
};