import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/axios/Axios";
import type { Message } from "@/types/chat.types";
import type { SessionInfo } from "@/types/session.types";
import { useQueryClient } from "@tanstack/react-query";
import { useDispatch } from "react-redux";
import { clearLayers } from "@/redux/slices/mapSlice";

interface UseSessionInitProps {
  sessionId: string | undefined;
  isAuthenticated: boolean;
}

export const useSessionInit = ({ sessionId, isAuthenticated }: UseSessionInitProps) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const currentSessionIdRef = useRef<string | undefined>(sessionId);

  const triggerAutoName = useCallback(
    async (sid: string, prompt: string) => {
      try {
        const { data } = await api.post(`/session/${sid}/auto-name`, {
          prompt,
        });
        queryClient.setQueryData<SessionInfo[]>(["sessions"], (old) =>
          old
            ? old.map((s) =>
              s.session_id === sid ? { ...s, name: data.name } : s
            )
            : []
        );
      } catch (err) {
        console.error("Auto-name failed:", err);
      }
    },
    [queryClient]
  );

  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      setIsSessionReady(false);
      currentSessionIdRef.current = undefined;
      dispatch(clearLayers());
      return;
    }

    const initSession = async () => {
      if (currentSessionIdRef.current !== sessionId) {
        setMessages([]);
        setIsSessionReady(false);
        currentSessionIdRef.current = sessionId;
        // Note: clearLayers is now also handled in the main component's session-change effect
      }

      if (!sessionId) {
        setIsSessionReady(true);
        return;
      }

      try {
        const res = await api.get<{ messages: Message[] }>(
          "/agent/messages",
          { params: { session_id: sessionId } }
        );
        setMessages(res.data.messages || []);
        setIsSessionReady(true);
      } catch (error) {
        console.error("Session initialization error:", error);
        setIsSessionReady(true);
      }
    };

    initSession();
  }, [sessionId, isAuthenticated, dispatch]);

  return {
    messages,
    setMessages,
    isSessionReady,
    setIsSessionReady,
    triggerAutoName,
    isLoading: !isSessionReady
  };
};
