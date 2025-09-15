import { useCallback, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useActiveAgentTasks } from "../../../hooks/useActiveAgentTasks";
import type { Message } from "../../../types/Message";
import type { WSMessage } from "../../../types/WSMessage";
import TaskInProgress from "./TaskInProgress";
import { useSSE } from "../../../hooks/useSSE";

interface RunningTasksProps {
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}

const RunningTasks: React.FC<RunningTasksProps> = ({ setMessages }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { data: activeSessionTasks = {} } = useActiveAgentTasks(sessionId);
  const { subscribe } = useSSE();

  const handleSSEMessage = useCallback(
    (msg: WSMessage) => {
      if (
        msg.type === "AGENT_TASK_RESPONSE" &&
        msg.data.session_id === sessionId
      ) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            type: "ai",
            content: msg.data.message,
            isStreaming: false,
            isAnalyzing: false,
            additional_kwargs: { created_at: new Date().toISOString() },
          },
        ]);
      }
    },
    [sessionId, setMessages]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  return (
    <>
      {activeSessionTasks?.tasks?.map((task) => (
        <TaskInProgress key={task.task_id} task={task} />
      ))}
    </>
  );
};

export default RunningTasks;
