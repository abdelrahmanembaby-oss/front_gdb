import React, { createContext, useContext } from "react";
import type { Message } from "@/types/chat.types";

export interface SessionControlsContextType {
  sessionId: string | undefined;
  isSessionReady: boolean;
  isStreaming: boolean;
  showToolCalls: boolean;
  setShowToolCalls: React.Dispatch<React.SetStateAction<boolean>>;
  handleSendMessage: (text: string) => Promise<void>;
  cancelStream: () => void;
  triggerAutoName: (sid: string, prompt: string) => Promise<void>;
  isLoading: boolean;
}

export interface SessionChatContextType {
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  forceScrollToken: number;
}

export const SessionControlsContext = createContext<SessionControlsContextType | undefined>(undefined);
export const SessionChatContext = createContext<SessionChatContextType | undefined>(undefined);

export const useSessionControls = () => {
  const context = useContext(SessionControlsContext);
  if (context === undefined) {
    throw new Error("useSessionControls must be used within a SessionProvider");
  }
  return context;
};

export const useSessionChat = () => {
  const context = useContext(SessionChatContext);
  if (context === undefined) {
    throw new Error("useSessionChat must be used within a SessionProvider");
  }
  return context;
};
