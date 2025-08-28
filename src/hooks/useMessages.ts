import { useQuery } from "@tanstack/react-query";
import api from "../axios/Axios";
import type { Message } from "../types/Message";

export function useMessages(sessionId?: string) {
  return useQuery<Message[]>({
    queryKey: ["messages", sessionId],
    queryFn: async () => {
      const res = await api.get<{ messages: Message[] }>("/agent/messages", {
        params: { session_id: sessionId },
      });
      return res.data.messages ?? [];
    },
    enabled: !!sessionId, // only fetch if sessionId exists
  });
}
