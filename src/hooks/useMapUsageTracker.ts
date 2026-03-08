import { useRef, useEffect, useCallback } from "react";
import api from "../axios/Axios";
import { config } from "../config/config";

/**
 * Hook for tracking Mapbox tile usage silently.
 * 
 * Batches requests in memory and reports them to the backend every 60 seconds
 * or when the component unmounts/tab closes.
 */
export const useMapUsageTracker = (sessionId: string | undefined, basemapId: string) => {
    const pendingTiles = useRef(0);
    const lastBasemapId = useRef(basemapId);
    const lastSessionId = useRef(sessionId);

    const increment = useCallback(() => {
        pendingTiles.current += 1;
    }, []);

    const syncUsage = useCallback(async () => {
        const quantity = pendingTiles.current;
        if (quantity === 0) return;

        const currentBasemap = lastBasemapId.current;
        const currentSession = lastSessionId.current;
        
        // Reset counter IMMEDIATELY
        pendingTiles.current = 0;

        try {
            await api.post("/metrics/usage/report", {
                session_id: currentSession,
                resource_type: "MAPBOX_TILE",
                quantity: quantity,
                metadata: { basemap_id: currentBasemap }
            });
        } catch (err) {
            console.error("[UsageTracker] Failed to report usage:", err);
        }
    }, []);

    // Keep refs in sync for reporting
    useEffect(() => {
        // If the basemap changes, sync the previous basemap's data before updating the ref
        if (lastBasemapId.current !== basemapId) {
            syncUsage();
            lastBasemapId.current = basemapId;
        }
    }, [basemapId, syncUsage]);

    useEffect(() => {
        // If the session changes, sync the old session's data before updating the ref
        if (lastSessionId.current !== sessionId) {
            syncUsage();
            lastSessionId.current = sessionId;
        }
    }, [sessionId, syncUsage]);

    // Periodic sync interval (60 seconds)
    useEffect(() => {
        const interval = setInterval(syncUsage, 60000);

        // HARD EXIT HANDLER: Tab closed / Browser killed
        const handleHardExit = () => {
            const quantity = pendingTiles.current;
            if (quantity === 0) return;
            
            // Reset counter IMMEDIATELY
            pendingTiles.current = 0;
            
            const token = localStorage.getItem("access_token");
            const body = JSON.stringify({
                session_id: lastSessionId.current,
                resource_type: "MAPBOX_TILE",
                quantity: quantity,
                metadata: { basemap_id: lastBasemapId.current }
            });

            fetch(`${config.apiBaseUrl}/metrics/usage/report`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body,
                keepalive: true
            });
        };

        window.addEventListener('beforeunload', handleHardExit);

        return () => {
            clearInterval(interval);
            window.removeEventListener('beforeunload', handleHardExit);
            // Final sync on React unmount (soft navigation)
            syncUsage();
        };
    }, [syncUsage, sessionId]);

    return { increment };
};
