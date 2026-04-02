import { createContext } from "react";

export type MessageHandler = (msg: any) => void;

export type SSEContextType = {
  isConnected: boolean;
  streamStatus: "connected" | "degraded" | "disconnected";
  streamError: string | null;
  subscribe: (handler: MessageHandler) => () => void;
  reconnect: () => void;
};

export const SSEContext = createContext<SSEContextType | undefined>(undefined);
