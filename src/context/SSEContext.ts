import { createContext } from "react";

export type MessageHandler = (msg: any) => void;

export type SSEContextType = {
  subscribe: (handler: MessageHandler) => () => void;
};

export const SSEContext = createContext<SSEContextType | undefined>(undefined);