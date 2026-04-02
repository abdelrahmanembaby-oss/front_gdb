import { useRef, useEffect, useCallback } from "react";
import api from "../axios/Axios";
import { config } from "../config/config";

/**
 * Hook for tracking Mapbox and Tile Server usage silently.
 * 
 * Batches requests in memory and reports them to the backend every 60 seconds
 * or when the component unmounts/tab closes.
 */
export const useMapUsageTracker = (sessionId: string | undefined, basemapId: string) => {
    const pendingUsage = useRef<Record<string, number>>({
        "MAPBOX_TILE": 0,
        "VECTOR_TILE": 0,
        "RASTER_TILE": 0
    });
    const lastBasemapId = useRef(basemapId);
    const lastSessionId = useRef(sessionId);

    const increment = useCallback((resourceType: "MAPBOX_TILE" | "VECTOR_TILE" | "RASTER_TILE" = "MAPBOX_TILE") => {
        pendingUsage.current[resourceType] = (pendingUsage.current[resourceType] || 0) + 1;
    }, []);

    const syncUsage = useCallback(async () => {
        const usage = { ...pendingUsage.current };
        const typesToReport = Object.entries(usage).filter(([_, quantity]) => quantity > 0);
        
        if (typesToReport.length === 0) return;

        const currentBasemap = lastBasemapId.current;
        const currentSession = lastSessionId.current;
        
        // Reset counter IMMEDIATELY
        Object.keys(pendingUsage.current).forEach(k => pendingUsage.current[k] = 0);

        try {
            // Report each resource type
            await Promise.all(typesToReport.map(([type, quantity]) => 
                api.post("/metrics/usage/report", {
                    session_id: currentSession,
                    resource_type: type,
                    quantity: quantity,
                    metadata: { basemap_id: currentBasemap }
                })
            ));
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
            const usage = { ...pendingUsage.current };
            const typesToReport = Object.entries(usage).filter(([_, quantity]) => quantity > 0);
            if (typesToReport.length === 0) return;
            
            // Reset counter IMMEDIATELY
            Object.keys(pendingUsage.current).forEach(k => pendingUsage.current[k] = 0);
            
            const token = localStorage.getItem("access_token");
            const currentSession = lastSessionId.current;
            const currentBasemap = lastBasemapId.current;

            typesToReport.forEach(([type, quantity]) => {
                const body = JSON.stringify({
                    session_id: currentSession,
                    resource_type: type,
                    quantity: quantity,
                    metadata: { basemap_id: currentBasemap }
                });

                // Use the same path as axios.post
                const url = `${config.apiBaseUrl}/metrics/usage/report`;

                fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body,
                    keepalive: true
                });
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
