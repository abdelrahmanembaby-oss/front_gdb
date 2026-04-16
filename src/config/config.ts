const {
  VITE_API_BASE_URL,
  VITE_MAPBOX_API_KEY,
  VITE_APP_ENV,
  VITE_FRONTEND_COMMIT_SHA,
  VITE_BACKEND_COMMIT_SHA,
  VITE_HELP_CENTER_BASE_URL,
} = import.meta.env;

const DEFAULT_HELP_CENTER_BASE_URL = "https://devdocs-21c57.firebaseapp.com";

export const config = {
  apiBaseUrl: VITE_API_BASE_URL as string,
  mapboxApiKey: VITE_MAPBOX_API_KEY as string,
  appEnv: (VITE_APP_ENV || "development") as "development" | "production" | "preprod",
  frontendCommitSha: (VITE_FRONTEND_COMMIT_SHA || "").trim(),
  backendCommitSha: (VITE_BACKEND_COMMIT_SHA || "").trim(),
  helpCenterBaseUrl: (VITE_HELP_CENTER_BASE_URL || DEFAULT_HELP_CENTER_BASE_URL).replace(/\/$/, ""),
};
