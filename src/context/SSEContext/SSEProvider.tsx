import { config } from "@/config/config";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { SSEContext, type MessageHandler } from "./SSEContext";
import { SSEEventType } from "../../constants/sseEvents";

export const SSEProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const listenersRef = useRef<MessageHandler[]>([]);
  const { id: sessionId } = useParams<{ id: string }>();
  const [isConnected, setIsConnected] = useState(false);
  const API_BASE_URL = config.apiBaseUrl;

  const subscribe = useCallback((handler: MessageHandler) => {
    listenersRef.current.push(handler);
    return () => {
      listenersRef.current = listenersRef.current.filter((h) => h !== handler);
    };
  }, []);

  useEffect(() => {
    if (!API_BASE_URL || !sessionId) return;

    const token = localStorage.getItem("access_token");
    const esUrl = `${API_BASE_URL}/session/sse/${sessionId}?token=${token}`;
    const es = new EventSource(esUrl);

    es.onopen = () => {
      console.log(`SSE connected for session ${sessionId}`);
    };

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === SSEEventType.CONNECTED) {
          setIsConnected(true);
          return;
        }
        listenersRef.current.forEach((cb) => cb(data));
      } catch (err) {
        console.error("Failed to parse SSE message:", err);
      }
    };

    es.onerror = (err) => {
      console.error("SSE error:", err);
      setIsConnected(false);
    };

    return () => {
      es.close();
      listenersRef.current = [];
      setIsConnected(false);
    };
  }, [API_BASE_URL, sessionId]);

  return (
    <SSEContext.Provider value={{ isConnected, subscribe }}>
      {children}
    </SSEContext.Provider>
  );
};
