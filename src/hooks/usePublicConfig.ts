import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { FormatConfig } from "../types/upload.types";

export interface PublicConfig {
    max_input_chars: number;
    max_file_upload_size: number;
    supported_formats?: Record<string, FormatConfig>;
    vector_tile_server?: string;
    raster_tile_server?: string;
    pricing_rates?: Record<string, number>;
    resource_units?: Record<string, string>;
    tile_auth_mode?: "api_key" | "session";
}

export const usePublicConfig = () => {
    return useQuery<PublicConfig>({
        queryKey: ["public-config"],
        queryFn: async () => {
            const res = await api.get("/config/public");
            return res.data;
        },
        staleTime: 1000 * 60 * 60, // 1 hour
    });
};
