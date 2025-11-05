const {
  VITE_API_BASE_URL,
} = import.meta.env;

export const config = {
  apiBaseUrl: VITE_API_BASE_URL as string,
};
