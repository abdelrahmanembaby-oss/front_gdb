import React, { useRef, useEffect } from "react";
import type { Message } from "../../../types/Message";
import MessageWithTools from "./MessageWithTools";
import MessageWithoutTools from "./MessageWithoutTools";
import RunningTasks from "./RunningTasks";
import Disclaimer from "./Disclaimer";

interface ChatSectionProps {
  messages: Message[];
  hideToolCalls: boolean;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  sessionId?: string;
  isDragging: boolean;
  chatHeight: number;
}

const ChatSection: React.FC<ChatSectionProps> = ({
  messages,
  hideToolCalls,
  setMessages,
  sessionId,
  isDragging,
  chatHeight,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const filteredMessages = messages.filter(
    (msg) => !msg.additional_kwargs?.is_task_update
  );

  return (
    <div
      className="overflow-y-auto px-4 sm:px-10 py-6 bg-white flex-1"
      style={{
        height: isDragging ? undefined : `${chatHeight}%`,
        transition: isDragging ? "none" : "height 0.3s ease-in-out",
      }}
    >
      {messages.length === 0 || !sessionId ? (
        <Disclaimer />
      ) : (
        <div className="w-full max-w-6xl mx-auto space-y-5">
          {filteredMessages.map((msg) =>
            hideToolCalls ? (
              <MessageWithoutTools
                key={msg.id || crypto.randomUUID()}
                msg={msg}
              />
            ) : (
              <MessageWithTools
                key={msg.id || crypto.randomUUID()}
                msg={msg}
              />
            )
          )}
          <RunningTasks setMessages={setMessages} />
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
};

export default ChatSection;
