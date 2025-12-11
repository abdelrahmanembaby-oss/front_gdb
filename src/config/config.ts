const {
  VITE_API_BASE_URL,
  VITE_MAPBOX_API_KEY,
  VITE_MAP_TILER_API_KEY,
} = import.meta.env;

export const config = {
  apiBaseUrl: VITE_API_BASE_URL as string,
  mapboxApiKey: VITE_MAPBOX_API_KEY as string,
  mapTilerApiKey: VITE_MAP_TILER_API_KEY as string,
};
