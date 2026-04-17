import { config } from "@/config/config";

/**
 * High-performance check to see if a URL belongs to Mapbox.
 */
export const isMapboxResource = (url: string): boolean => {
  return url.startsWith("mapbox://") || 
         url.includes("api.mapbox.com") || 
         url.includes("tiles.mapbox.com");
};

/**
 * Checks if a URL host matches one of our known tile servers.
 * Avoids 'new URL()' overhead by using simple string checks where possible.
 */
export const isKnownTileServer = (host: string, vectorHost: string | null, rasterHost: string | null): boolean => {
  if (!host) return false;
  return (
    host === vectorHost ||
    host === rasterHost ||
    host === "localhost:8002" ||
    host === "localhost:8000"
  );
};

/**
 * Returns the appropriate authentication header for a given URL.
 * Accepts an optional pre-parsed 'host' to avoid redundant 'new URL()' calls.
 */
export const getAuthHeaderForUrl = (
  url: string, 
  host: string | null = null
): { [key: string]: string } | null => {
  // 1. Internal API Authentication
  if (url.includes(config.apiBaseUrl) || url.includes("/api/v1/")) {
    const token = localStorage.getItem("access_token");
    if (token) return { Authorization: `Bearer ${token}` };
  }

  // 2. External Tile Server Authentication (handled by host-specific keys)
  try {
    // Only parse URL if we suspect it's an external server (not Mapbox/Internal)
    if (!url.startsWith("mapbox://") && !url.includes("api.mapbox.com")) {
      const currentHost = host || new URL(url).host;
      const apiKey = sessionStorage.getItem(`ext_tile_key_${currentHost}`);
      if (apiKey) return { "x-api-key": apiKey };
    }
  } catch {
    // Not a valid absolute URL, skip
  }

  return null;
};
