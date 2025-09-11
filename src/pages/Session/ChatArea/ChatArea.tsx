import React, { useEffect, useRef } from "react";
import { useActiveSessionTasks } from "../../../hooks/useActiveSessionTasks";
import type { Message } from "../../../types/Message";
import Disclaimer from "./Disclaimer";
import MessageWithTools from "./MessageWithTools";
import MessageWithoutTools from "./MessageWithoutTools";
import TaskInProgress from "./TaskInProgress";

interface ChatAreaProps {
  sessionId: string | undefined;
  messages: Message[];
  isFilePanelCollapsed: boolean;
  hideToolCalls: boolean;
  isStreaming: boolean;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}

const ChatArea: React.FC<ChatAreaProps> = ({
  sessionId,
  messages,
  isFilePanelCollapsed,
  hideToolCalls,
  setMessages,
}) => {
  const { data: activeSessionTasks = {} } = useActiveSessionTasks(sessionId);
  useEffect(() => {
    if (activeSessionTasks?.update_message) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          type: "ai",
          content: activeSessionTasks.update_message, // the actual update message
          isStreaming: false,
          isAnalyzing: false,
          additional_kwargs: {
            created_at: new Date().toISOString(),
          },
        },
      ]);
    }
  }, [activeSessionTasks?.update_message, setMessages]);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const filteredMessages = messages.filter(
    (msg) => !msg.additional_kwargs?.isTaskUpdate
  );
  return (
    <div
      className={`flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-white transition-all duration-300 ${
        isFilePanelCollapsed ? "pr-4" : "pr-80"
      }`}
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
                // sessionTasks={sessionTasks}
                key={msg.id || crypto.randomUUID()}
                msg={msg}
              />
            )
          )}
          {activeSessionTasks?.tasks?.map((task) => {
            return <TaskInProgress key={task.task_id} task={task} />;
          })}
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
};

export default ChatArea;
