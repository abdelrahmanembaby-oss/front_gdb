import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";

interface PublicConfig {
    max_input_chars: number;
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
