import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import BrandLoading from "../../../components/BrandLoading";
import { useSessionTasks } from "../../../hooks/useSessionTasks";
import { useSSE } from "../../../hooks/useSSE";
import type { Message } from "../../../types/Message";
import type { SSEMessage } from "../../../types/SSEMessage";
import type { TaskDetails } from "../../../types/TaskDetails";
import {
  startProcessing,
  finishProcessing,
  selectProcessingTasks,
} from "../../../redux/slices/sessionSlice";

interface RunningTasksProps {
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}

const RunningTasks: React.FC<RunningTasksProps> = ({ setMessages }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { data: tasks = [] } = useSessionTasks(sessionId);
  const { subscribe } = useSSE();
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const processingTasks = useSelector(selectProcessingTasks);

  const handleSSEMessage = useCallback(
    (msg: SSEMessage) => {
      const data = msg.data;
      if (!data) return;

      switch (msg.type) {
        case "TASK_STATE":
          if (data.name !== "run_python_task") break;

          if (!["PENDING", "PROGRESS", "RETRY"].includes(data.status)) {
            dispatch(startProcessing(data.task_id));

            setTimeout(() => {
              dispatch(finishProcessing(data.task_id));
            }, 30000);
          }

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

        case "AGENT_TASK_RESPONSE":
          dispatch(finishProcessing(data.task_id));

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
    [dispatch, sessionId, setMessages, queryClient]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  const visibleTasks = tasks.filter(
    (t) =>
      t.name === "run_python_task" &&
      (["PENDING", "PROGRESS", "RETRY"].includes(t.status) ||
        processingTasks[t.task_id])
  );

  return (
    <>
      {visibleTasks.map((task) => {
        const isProcessingResults = processingTasks[task.task_id];

        return (
          <div
            key={task.task_id}
            className="flex justify-start transition-all duration-300 ease-in-out"
          >
            <div className="w-full max-w-md border rounded-xl p-4 shadow-sm bg-yellow-50 border-yellow-200 text-yellow-800 mb-2">
              <div className="font-medium mb-2">Background Task</div>
              {task.description && (
                <div className="text-sm mb-2">
                  <span className="font-semibold">Description:</span>{" "}
                  {task.description}
                </div>
              )}
              <div className="text-sm mb-3">
                <span className="font-semibold">Status:</span>{" "}
                {isProcessingResults ? "Processing results…" : task.status}
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <BrandLoading />
                <span>
                  {isProcessingResults
                    ? "Generating response based on results…"
                    : "Please wait while this finishes…"}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
};

export default RunningTasks;
