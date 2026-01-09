import api from "@/axios/Axios";
import { getTileBaseUrl } from "@/utils/tileServer";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

export interface RasterAccess {
  name: string;
  token: string;
  tileBaseUrl: string;
  expiresAt?: string;
}

const TOKEN_REFRESH_WINDOW_MS = 60 * 1000;

const isTokenExpired = (access?: RasterAccess | null): boolean => {
  if (!access?.expiresAt) return true;
  const expiresAt = Date.parse(access.expiresAt);
  if (!Number.isFinite(expiresAt)) return true;
  return expiresAt - Date.now() <= TOKEN_REFRESH_WINDOW_MS;
};

export const useRasterTileAccess = (sessionId?: string) => {
  const queryClient = useQueryClient();
  const refreshTimersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const fetchRasterAccess = useCallback(
    async (
      filename: string,
      options?: { throwOnError?: boolean }
    ): Promise<RasterAccess | null> => {
      if (!sessionId) return null;
      try {
        const res = await api.get("/visualizations/tiles/access", {
          params: { filename, session_id: sessionId, type: "cog" },
        });
        const access: RasterAccess = {
          name: filename,
          token: res.data.token as string,
          tileBaseUrl: getTileBaseUrl(),
          expiresAt: res.data.expires_at as string,
        };
        queryClient.setQueryData(["raster", filename, sessionId], access);
        return access;
      } catch (err) {
        if (options?.throwOnError) {
          throw err;
        }
        return null;
      }
    },
    [queryClient, sessionId]
  );

  const getRasterAccess = useCallback(
    async (filename: string): Promise<RasterAccess | null> => {
      const cached = queryClient.getQueryData<RasterAccess>([
        "raster",
        filename,
        sessionId,
      ]);
      if (cached && !isTokenExpired(cached)) return cached;
      return fetchRasterAccess(filename);
    },
    [fetchRasterAccess, queryClient, sessionId]
  );

  const scheduleRasterRefresh = useCallback(
    (rasterData: RasterAccess[]) => {
      const timers = refreshTimersRef.current;
      const activeNames = new Set(rasterData.map((r) => r.name));

      for (const [name, timer] of timers.entries()) {
        if (!activeNames.has(name)) {
          clearTimeout(timer);
          timers.delete(name);
        }
      }

      rasterData.forEach((raster) => {
        if (!raster.expiresAt) return;
        const expiresAt = Date.parse(raster.expiresAt);
        if (!Number.isFinite(expiresAt)) return;
        const delay = expiresAt - Date.now() - TOKEN_REFRESH_WINDOW_MS;
        const nextDelay = Math.max(delay, 0);

        if (timers.has(raster.name)) {
          clearTimeout(timers.get(raster.name) as NodeJS.Timeout);
          timers.delete(raster.name);
        }

        const timeout = setTimeout(async () => {
          await fetchRasterAccess(raster.name);
        }, nextDelay);

        timers.set(raster.name, timeout);
      });
    },
    [fetchRasterAccess]
  );

  useEffect(() => {
    return () => {
      const timers = refreshTimersRef.current;
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  return { fetchRasterAccess, getRasterAccess, scheduleRasterRefresh };
};
