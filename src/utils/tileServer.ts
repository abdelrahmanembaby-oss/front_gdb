import axios from "axios";
import { config } from "@/config/config";

const UNAVAILABLE_STATUSES = new Set([502, 503, 504]);
const TILE_SERVICE_UNAVAILABLE_CODE = "TILE_SERVICE_UNAVAILABLE";
const TILE_SERVICE_UNAVAILABLE_MESSAGE = "Tile server unavailable";

export const isTileServerUnavailable = (error: unknown): boolean => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { code?: string; detail?: unknown }
      | undefined;
    const detail = data?.detail as
      | { code?: string; message?: string }
      | string
      | undefined;
    const detailCode =
      typeof detail === "object" ? detail.code : undefined;
    const detailMessage =
      typeof detail === "object" ? detail.message : undefined;
    const topLevelCode = typeof data?.code === "string" ? data.code : undefined;
    if (
      detailCode === TILE_SERVICE_UNAVAILABLE_CODE ||
      topLevelCode === TILE_SERVICE_UNAVAILABLE_CODE ||
      detailMessage === TILE_SERVICE_UNAVAILABLE_MESSAGE
    ) {
      return true;
    }
    if (!error.response) return true;
    const status = error.response.status;
    return UNAVAILABLE_STATUSES.has(status);
  }

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return (
      message.includes("failed to fetch") ||
      message.includes("network error") ||
      message.includes("networkerror")
    );
  }

  return false;
};

export const getTileServerUnavailableToast = () => ({
  title: "Map server unavailable",
  description: "Please try again later.",
  color: "danger" as const,
});

export const getTileBaseUrl = (): string =>
  `${config.apiBaseUrl.replace(/\/$/, "")}/tiles`;
