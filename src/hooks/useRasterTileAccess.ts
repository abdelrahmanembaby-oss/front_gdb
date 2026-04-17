import api from "@/axios/Axios";
import { queryKeys } from "@/utils/queryKeys";
import { TOKEN_REFRESH_WINDOW_MS } from "@/constants/tileAccess";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

export interface RasterAccess {
  assetId: string;
  token: string;
  tileBaseUrl: string;
  metadata?: any;
  renderContract?: any;
}

export const useRasterTileAccess = (sessionId?: string) => {
  const queryClient = useQueryClient();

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
        
        // 🔹 Always handle as external (store key for host)
        if (res.data.token && res.data.url) {
          const host = new URL(res.data.url).host;
          sessionStorage.setItem(`ext_tile_key_${host}`, res.data.token);
        }

        const access: RasterAccess = {
          assetId: assetId,
          token: res.data.token as string,
          tileBaseUrl: res.data.url as string,
          metadata: {
            ...(res.data.metadata || {}),
            render_contract: res.data.render_contract || res.data.metadata?.render_contract || null,
          },
          renderContract: res.data.render_contract || res.data.metadata?.render_contract || null,
        };
        queryClient.setQueryData(queryKeys.raster(assetId, sessionId!), access);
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
      const cached = queryClient.getQueryData<RasterAccess>(queryKeys.raster(assetId, sessionId!));
      if (cached) return cached;
      return fetchRasterAccess(assetId);
    },
    [fetchRasterAccess, queryClient, sessionId]
  );

  return { fetchRasterAccess, getRasterAccess };
};
