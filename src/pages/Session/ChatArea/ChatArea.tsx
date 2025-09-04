import React, { useEffect, useRef } from "react";
import { useSessionTasks } from "../../../hooks/useSessionTasks";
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
}

const ChatArea: React.FC<ChatAreaProps> = ({
  sessionId,
  messages,
  isFilePanelCollapsed,
  hideToolCalls,
}) => {
  const { data: activeSessionTasks = [] } = useSessionTasks(sessionId);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div
      className={`flex-1 overflow-y-auto px-4 sm:px-10 py-6 bg-white transition-all duration-300 ${isFilePanelCollapsed ? "pr-4" : "pr-80"
        }`}
    >
      {messages.length === 0 || !sessionId ? (
        <Disclaimer />
      ) : (
        <div className="w-full max-w-6xl mx-auto space-y-5">
          {messages.map((msg) =>
            hideToolCalls ? (
              <MessageWithoutTools
                key={msg.id || crypto.randomUUID()}
                msg={msg}
              />
            ) : (
              <MessageWithTools key={msg.id || crypto.randomUUID()} msg={msg} />
            )
          )}

          {activeSessionTasks.length > 0 && (
            <>
              {activeSessionTasks
                .filter(
                  (t) => t.status === "PENDING" || t.status === "PROGRESS"
                )
                .map((task) => (
                  <TaskInProgress
                    key={task.task_id || crypto.randomUUID()}
                    task={task}
                  />
                ))}
            </>
          )}

          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
};

export default ChatArea;
