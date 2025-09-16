import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useSessionTasks } from "../../../hooks/useSessionTasks";
import { useSSE } from "../../../hooks/useSSE";
import type { Message } from "../../../types/Message";
import type { SSEMessage } from "../../../types/SSEMessage";
import type { TaskDetails } from "../../../types/TaskDetails";
import TaskInProgress from "./TaskInProgress";

interface RunningTasksProps {
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}

const RunningTasks: React.FC<RunningTasksProps> = ({ setMessages }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { data: tasks = [] } = useSessionTasks(sessionId);
  const { subscribe } = useSSE();
  const queryClient = useQueryClient();

  const handleSSEMessage = useCallback(
    (msg: SSEMessage) => {
      const data = msg.data;

      if (!data || data.session_id !== sessionId) return;

      switch (msg.type) {
        case "AGENT_TASK_RESPONSE":
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              type: "ai",
              content: data.message,
              isStreaming: false,
              isAnalyzing: false,
              additional_kwargs: { created_at: new Date().toISOString() },
            },
          ]);
          break;

        case "TASK_STATE":
          if (data.task_name !== "run_python_task") break;

          // Update query cache
          queryClient.setQueryData<TaskDetails[]>(
            ["session-tasks", sessionId, []],
            (old = []) => {
              const idx = old.findIndex((t) => t.task_id === data.task_id);
              if (idx >= 0) {
                const updated = [...old];
                updated[idx] = { ...updated[idx], ...data };
                return updated;
              } else if (data.status === "PENDING") {
                return [...old, data];
              }
              return old;
            }
          );
          if (data.status === "REVOKED") {
            addToast({
              title: "Task Canceled",
              color: "success",
              description: `Task ${data.task_id} has been successfully canceled.`,
            });
          }

          break;

        case "AGENT_TASK_RESPONSE_STREAM":
          setMessages((prev) => {
            const idx = prev.findIndex(
              (m) => m.additional_kwargs?.message_id === data.message_id
            );

            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = {
                ...updated[idx],
                content: updated[idx].content + data.token,
                isStreaming: true,
              };
              return updated;
            } else {
              return [
                ...prev,
                {
                  id: crypto.randomUUID(),
                  type: "ai",
                  content: data.token,
                  isStreaming: true,
                  isAnalyzing: false,
                  additional_kwargs: {
                    created_at: new Date().toISOString(),
                    message_id: data.message_id,
                    task_id: data.task_id,
                  },
                },
              ];
            }
          });
          break;

        case "AGENT_TASK_RESPONSE_STREAM_END":
          setMessages((prev) =>
            prev.map((m) =>
              m.additional_kwargs?.message_id === data.message_id
                ? { ...m, isStreaming: false }
                : m
            )
          );
          break;

        default:
          break;
      }
    },
    [sessionId, setMessages, queryClient]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  const activeTasks = tasks.filter((t: TaskDetails) =>
    ["PENDING", "PROGRESS", "RETRY"].includes(t.status)
  );

  return (
    <>
      {activeTasks?.map((task) => (
        <TaskInProgress key={task.task_id} task={task} />
      ))}
    </>
  );
};

export default RunningTasks;
