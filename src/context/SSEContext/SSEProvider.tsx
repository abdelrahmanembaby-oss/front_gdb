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
    
    const esUrl = `${API_BASE_URL}/sse?token=${token}`;
    const es = new EventSource(esUrl);
    eventSourceRef.current = es;

    es.onopen = () => {
    };

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.event_type === SSEEventType.CONNECTED) {
          setIsConnected(true);
          setStreamStatus("connected");
          setStreamError(null);
          return;
        }
        if (data.event_type === SSEEventType.STREAM_ERROR) {
          setIsConnected(true);
          setStreamStatus("degraded");
          setStreamError(
            typeof data.message === "string"
              ? data.message
              : "Stream paused; retrying."
          );
          return;
        }
        if (data.event_type === SSEEventType.STREAM_RESTORED) {
          setIsConnected(true);
          setStreamStatus("connected");
          setStreamError(null);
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
      reconnectTimerRef.current = window.setTimeout(() => {
        eventSourceRef.current?.close();
        eventSourceRef.current = null;
        setStreamError("Reconnecting stream...");
        setStreamStatus("disconnected");
        openEventSource();
      }, 5000);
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
      // We do not clear listeners on re-connect so subscribers survive
      setIsConnected(false);
      setStreamStatus("disconnected");
      setStreamError(null);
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
