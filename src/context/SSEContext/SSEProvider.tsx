import { config } from "@/config/config";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { SSEContext, type MessageHandler } from "./SSEContext";
import { SSEEventType } from "../../constants/sseEvents";
import { UploadTaskManager } from "../../services/UploadTaskManager";

export const SSEProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const listenersRef = useRef<MessageHandler[]>([]);
  const { id: sessionId } = useParams<{ id: string }>();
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
    if (!API_BASE_URL || !sessionId) return;
    const token = localStorage.getItem("access_token");
    const esUrl = `${API_BASE_URL}/session/sse/${sessionId}?token=${token}`;
    const es = new EventSource(esUrl);
    eventSourceRef.current = es;

    es.onopen = () => {
      console.log(`SSE connected for session ${sessionId}`);
    };

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === SSEEventType.CONNECTED) {
          setIsConnected(true);
          setStreamStatus("connected");
          setStreamError(null);
          return;
        }
        if (data.type === SSEEventType.STREAM_ERROR) {
          setIsConnected(true);
          setStreamStatus("degraded");
          setStreamError(
            typeof data.message === "string"
              ? data.message
              : "Stream paused; retrying."
          );
          return;
        }
        if (data.type === SSEEventType.STREAM_RESTORED) {
          setIsConnected(true);
          setStreamStatus("connected");
          setStreamError(null);
          return;
        }

        // Forward task state updates to UploadTaskManager if needed
        if (sessionId && data.type === SSEEventType.TASK_STATE) {
          UploadTaskManager.instance.handleSSEEvent(sessionId, data);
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
  }, [API_BASE_URL, sessionId]);

  useEffect(() => {
    if (!API_BASE_URL || !sessionId) return;

    openEventSource();

    return () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      listenersRef.current = [];
      setIsConnected(false);
      setStreamStatus("disconnected");
      setStreamError(null);
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [API_BASE_URL, sessionId, openEventSource]);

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
          if (API_BASE_URL && sessionId) {
            openEventSource();
          }
        },
      }}
    >
      {children}
    </SSEContext.Provider>
  );
};
