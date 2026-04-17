/// <reference types="vite/client" />


interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_MAPBOX_API_KEY: string;
  readonly VITE_APP_ENV?: "development" | "production" | "preprod";
  readonly VITE_FRONTEND_COMMIT_SHA?: string;
  readonly VITE_BACKEND_COMMIT_SHA?: string;
  readonly VITE_HELP_CENTER_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
