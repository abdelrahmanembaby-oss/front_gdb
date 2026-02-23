import { addToast } from "@heroui/react";
import axios from "axios";
import { config } from "../config/config";

const api = axios.create({
  baseURL: config.apiBaseUrl,
});

api.interceptors.request.use((request) => {
  const token = localStorage.getItem("access_token");

  // Only set header from localStorage if it's not already provided manually
  if (!request.headers.get("Authorization") && token) {
    request.headers.set("Authorization", `Bearer ${token}`);
  }

  return request;
});

let isRefreshing = false;
let failedQueue: any[] = [];
let logoutInProgress = false;

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

const forceLogout = (
  title: string,
  description: string,
  color: "danger" | "warning"
) => {
  if (logoutInProgress) return;
  logoutInProgress = true;

  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("griidai.auth");

  addToast({ title, description, color, timeout: 3000 });

  // small delay so toast appears before redirect
  setTimeout(() => {
    logoutInProgress = false;
    window.location.href = "/";
  }, 3000);
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const refreshToken = localStorage.getItem("refresh_token");

    // --- Handle expired/invalid access token (401) ---
    if (
      error.response?.status === 401 &&
      refreshToken &&
      !originalRequest._retry
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers["Authorization"] = "Bearer " + token;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${config.apiBaseUrl}/auth/refresh`,
          {},
          { headers: { Authorization: `Bearer ${refreshToken}` } }
        );

        localStorage.setItem("access_token", data.access_token);
        localStorage.setItem("refresh_token", data.refresh_token);

        processQueue(null, data.access_token);

        originalRequest.headers["Authorization"] =
          "Bearer " + data.access_token;
        return api(originalRequest);
      } catch (err) {
        processQueue(err, null);

        forceLogout("Session expired", "Please login again", "danger");

        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }

    // --- Handle deleted user (404 User not found) ---
    if (
      error.response?.status === 404 &&
      error.response?.data?.detail === "User not found"
    ) {
      forceLogout(
        "Account not found",
        "Your account may have been removed or disabled.",
        "danger"
      );
      return Promise.reject(error);
    }

    return Promise.reject(error);
  }
);

export default api;
