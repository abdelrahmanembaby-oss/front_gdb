import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import BrandLoading from "../../../components/BrandLoading";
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

  // Track tasks that are in pre-agent state
  const [processingTasks, setProcessingTasks] = useState<
    Record<string, boolean>
  >({});

  const handleSSEMessage = useCallback(
    (msg: SSEMessage) => {
      const data = msg.data;
      if (!data || data.session_id !== sessionId) return;

      switch (msg.type) {
        case "TASK_STATE":
          if (data.name !== "run_python_task") break;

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
            // Remove from processingTasks if it was there
            setProcessingTasks((prev) => {
              const copy = { ...prev };
              delete copy[data.task_id];
              return copy;
            });
          }
          break;

        case "PRE_AGENT_TASK_RESPONSE":
          setProcessingTasks((prev) => ({
            ...prev,
            [data.task_id]: true,
          }));

          // Timeout in case AGENT_TASK_RESPONSE never comes
          setTimeout(() => {
            setProcessingTasks((prev) => {
              const copy = { ...prev };
              delete copy[data.task_id];
              return copy;
            });
          }, 30000); // 30 seconds
          break;

        case "AGENT_TASK_RESPONSE":
          setProcessingTasks((prev) => {
            const copy = { ...prev };
            delete copy[data.task_id];
            return copy;
          });

          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              type: "ai",
              content: data.message,
              isStreaming: false,
              isAnalyzing: false,
              additional_kwargs: {
                created_at: new Date().toISOString(),
                task_id: data.task_id,
              },
            },
          ]);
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

  console.log(tasks)
  const activeTasks = tasks.filter(
    (t: TaskDetails) =>
      t.name === "run_python_task" &&
      ["PENDING", "PROGRESS", "RETRY"].includes(t.status)
  );

  return (
    <>
      {Object.keys(processingTasks).map((taskId) => (
        <div
          key={taskId}
          className="flex gap-3 items-center w-full max-w-md border rounded-xl p-4 shadow-sm mb-2
               bg-yellow-50 border-yellow-200 text-yellow-800"
        >
          <BrandLoading />
          <div className="text-sm">
            <div className="font-medium">Processing Results</div>
            <div className="text-gray-600 text-sm">
              Execution complete. Generating response based on results…
            </div>
          </div>
        </div>
      ))}

      {/* Render active tasks */}
      {activeTasks?.map((task) => (
        <TaskInProgress key={task.task_id} task={task} />
      ))}
    </>
  );
};

export default RunningTasks;
