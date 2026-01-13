import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { FormatConfig } from "../types/upload.types";
import { SUPPORTED_FORMATS } from "../utils/data";

type SupportedFormatsResponse = {
  formats: Record<string, FormatConfig>;
};

export const useSupportedFormats = () => {
  return useQuery({
    queryKey: ["supportedFormats"],
    queryFn: async () => {
      const { data } = await api.get<SupportedFormatsResponse>("/files/supported-formats");
      return data.formats;
    },
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
    placeholderData: SUPPORTED_FORMATS,
  });
};
