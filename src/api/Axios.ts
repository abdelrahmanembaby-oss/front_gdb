import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string;

const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((request) => {
  const token = localStorage.getItem("access_token");

  const headers = request.headers as any;

  if (token) {
    if (headers?.set) {
      headers.set("Authorization", `Bearer ${token}`);
    } else {
      request.headers = {
        ...(request.headers || {}),
        Authorization: `Bearer ${token}`,
      } as any;
    }
  } else {
    if (headers?.set) {
      if (headers.delete) headers.delete("Authorization");
    } else if (request.headers && (request.headers as any).Authorization) {
      const h: any = { ...(request.headers as any) };
      delete h.Authorization;
      request.headers = h;
    }
  }

  return request;
});

export default api;
