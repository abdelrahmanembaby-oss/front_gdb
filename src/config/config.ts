const {
  VITE_API_BASE_URL,
  VITE_MAPBOX_API_KEY,
  VITE_APP_ENV,
} = import.meta.env;

export const config = {
  apiBaseUrl: VITE_API_BASE_URL as string,
  mapboxApiKey: VITE_MAPBOX_API_KEY as string,
  appEnv: (VITE_APP_ENV || "development") as "development" | "production" | "preprod",
};
