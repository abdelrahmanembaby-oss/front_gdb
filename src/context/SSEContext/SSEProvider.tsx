import { config } from "@/config/config";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { SSEContext, type MessageHandler } from "./SSEContext";
import { SSEEventType } from "../../constants/sseEvents";
import { handleUploadSSEEvent } from "../../redux/slices/uploadThunks";
import store from "../../redux/store";
import { useAuth } from "../../hooks/useAuth";

export const SSEProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const listenersRef = useRef<MessageHandler[]>([]);
  const { isAuthenticated } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [streamStatus, setStreamStatus] = useState<
    "connected" | "degraded" | "disconnected"
  >("disconnected");
  const [streamError, setStreamError] = useState<string | null>(null);
  const API_BASE_URL = config.apiBaseUrl;
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  
  // Track the last event ID to resume the stream after reconnection
  const lastEventIdRef = useRef<string | null>(null);
  
  // Track retry count for exponential backoff
  const retryCountRef = useRef<number>(0);

  const subscribe = useCallback((handler: MessageHandler) => {
    listenersRef.current.push(handler);
    return () => {
      listenersRef.current = listenersRef.current.filter((h) => h !== handler);
    };
  }, []);

  const openEventSource = useCallback(() => {
    if (!API_BASE_URL || !isAuthenticated) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;

    // Pass last_id on reconnect so the backend replays missed events from
    // the Redis stream. Without this, a new EventSource instance starts at "$"
    // (new events only) and any chunks sent while disconnected are lost.
    const lastId = lastEventIdRef.current;
    const sseUrl = lastId
      ? `${API_BASE_URL}/sse?token=${token}&last_id=${encodeURIComponent(lastId)}`
      : `${API_BASE_URL}/sse?token=${token}`;
    const es = new EventSource(sseUrl);
    eventSourceRef.current = es;

    es.onopen = () => {
      setIsConnected(true);
      setStreamStatus("connected");
      setStreamError(null);
      retryCountRef.current = 0; // Reset retry count on successful connection
    };

    es.onmessage = (event) => {
      // Browser automatically provides lastEventId if the server sent an 'id:' field
      if (event.lastEventId) {
        lastEventIdRef.current = event.lastEventId;
      }

      try {
        const data = JSON.parse(event.data);

        // Built-in Stream Events
        if (data.event_type === SSEEventType.CONNECTED) {
          setIsConnected(true);
          setStreamStatus("connected");
          setStreamError(null);
          retryCountRef.current = 0; // Reset retry count on successful message
          return;
        }

        // Forward task & asset state updates to Redux directly
        if (data.event_type === SSEEventType.TASK_STATE || data.event_type === SSEEventType.ASSET_UPDATED) {
          if (data.session_id) {
            store.dispatch(handleUploadSSEEvent(data.session_id, data) as any);
          }
        }

        listenersRef.current.forEach((cb) => cb(data));
      } catch (err) {
        console.error("Failed to parse SSE message:", err);
      }
    };

    es.onerror = (err) => {
      console.error("SSE error:", err);
      setIsConnected(false);
      setStreamStatus("disconnected");
      
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      
      // HYBRID BACKOFF LOGIC
      // 1st Retry: 1s, 2nd: 2s, 3rd: 5s, 4th+: Cap at 10s
      const backoffDelays = [1000, 2000, 5000, 10000];
      const delay = backoffDelays[Math.min(retryCountRef.current, backoffDelays.length - 1)];
      
      retryCountRef.current += 1;
      
      reconnectTimerRef.current = window.setTimeout(() => {
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setStreamError(retryCountRef.current > 1 ? `Reconnecting in ${delay/1000}s...` : "Reconnecting stream...");
        openEventSource();
      }, delay);
    };
  }, [API_BASE_URL, isAuthenticated]);

  useEffect(() => {
    if (!API_BASE_URL || !isAuthenticated) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
        setIsConnected(false);
        setStreamStatus("disconnected");
      }
      return;
    }

    openEventSource();

    return () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      setIsConnected(false);
      setStreamStatus("disconnected");
      setStreamError(null);
      retryCountRef.current = 0;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [API_BASE_URL, isAuthenticated, openEventSource]);

  return (
    <SSEContext.Provider
      value={{
        isConnected,
        streamStatus,
        streamError,
        subscribe,
        reconnect: () => {
          retryCountRef.current = 0; // Manual reconnect resets backoff
          if (reconnectTimerRef.current) {
            window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
          eventSourceRef.current?.close();
          eventSourceRef.current = null;
          setStreamStatus("disconnected");
          setStreamError(null);
          if (API_BASE_URL && isAuthenticated) {
            openEventSource();
          }
        },
      }}
    >
      {children}
    </SSEContext.Provider>
  );
};
