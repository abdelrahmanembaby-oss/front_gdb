import api from "@/axios/Axios";
import { getTileBaseUrl } from "@/utils/tileServer";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

export interface RasterAccess {
  assetId: string;
  token: string;
  internalToken: string;
  tileBaseUrl: string;
  internalTileUrl: string;
  expiresAt?: string;
  metadata?: any;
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
      assetId: string,
      options?: { throwOnError?: boolean }
    ): Promise<RasterAccess | null> => {
      if (!sessionId) return null;
      try {
        const res = await api.get("/visualizations/tiles/access", {
          params: { asset_id: assetId, session_id: sessionId, type: "cog" },
        });
        const isExternal = !!res.data.metadata?.is_external;
        if (isExternal && res.data.token) {
          const host = new URL(res.data.url || getTileBaseUrl()).host;
          sessionStorage.setItem(`ext_tile_key_${host}`, res.data.token);
        }

        const access: RasterAccess = {
          assetId: assetId,
          token: res.data.token as string,
          internalToken: (res.data.internal_token as string) || (res.data.token as string),
          tileBaseUrl: (res.data.url as string) || getTileBaseUrl(),
          internalTileUrl: getTileBaseUrl(),
          expiresAt: res.data.expires_at as string,
          metadata: res.data.metadata,
        };
        queryClient.setQueryData(["raster", assetId, sessionId], access);
        return access;
      } catch (err: any) {
        // 🔹 409 Conflict means the backend is still finalizing the COG.
        // Return null to allow standard query retry logic to handle it later.
        if (err.response?.status === 409) {
          return null;
        }
        if (options?.throwOnError) {
          throw err;
        }
        return null;
      }
    },
    [queryClient, sessionId]
  );

  const getRasterAccess = useCallback(
    async (assetId: string): Promise<RasterAccess | null> => {
      const cached = queryClient.getQueryData<RasterAccess>([
        "raster",
        assetId,
        sessionId,
      ]);
      if (cached && !isTokenExpired(cached)) return cached;
      return fetchRasterAccess(assetId);
    },
    [fetchRasterAccess, queryClient, sessionId]
  );

  const scheduleRasterRefresh = useCallback(
    (rasterData: RasterAccess[]) => {
      const timers = refreshTimersRef.current;
      const activeIds = new Set(rasterData.map((r) => r.assetId));

      for (const [id, timer] of timers.entries()) {
        if (!activeIds.has(id)) {
          clearTimeout(timer);
          timers.delete(id);
        }
      }

      rasterData.forEach((raster) => {
        if (!raster.expiresAt) return;
        const expiresAt = Date.parse(raster.expiresAt);
        if (!Number.isFinite(expiresAt)) return;
        const delay = expiresAt - Date.now() - TOKEN_REFRESH_WINDOW_MS;
        const nextDelay = Math.max(delay, 0);

        if (timers.has(raster.assetId)) {
          clearTimeout(timers.get(raster.assetId) as NodeJS.Timeout);
          timers.delete(raster.assetId);
        }

        const timeout = setTimeout(async () => {
          await fetchRasterAccess(raster.assetId);
        }, nextDelay);

        timers.set(raster.assetId, timeout);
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
