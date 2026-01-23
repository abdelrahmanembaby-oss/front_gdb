import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import BrandLoading from "../../../../components/BrandLoading";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import { useSSE } from "../../../../hooks/useSSE";
import {
  finishProcessing,
  selectProcessingTasks,
  startProcessing,
} from "../../../../redux/slices/sessionSlice";
import {
  ACTIVE_TASK_STATUSES,
  TaskStatus,
} from "../../../../constants/taskStatus";
import { SSEEventType } from "../../../../constants/sseEvents";
import type { Message, SSEMessage } from "../../../../types/chat.types";
import type { TaskDetails } from "../../../../types/api.types";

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

  useEffect(() => {
    if (!sessionId) return;
    const hasActiveTasks = tasks.some((task) =>
      ACTIVE_TASK_STATUSES.has(task.status)
    );
    if (!hasActiveTasks) return;

    const intervalId = window.setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ["session-tasks", sessionId] });
    }, 30000);

    return () => window.clearInterval(intervalId);
  }, [tasks, sessionId, queryClient]);

  const handleSSEMessage = useCallback(
    (msg: SSEMessage) => {
      const data = msg.data;
      if (!data) return;

      switch (msg.type) {
        case SSEEventType.TASK_STATE:
          if (
            ![
              TaskStatus.PENDING,
              TaskStatus.PROGRESS,
              TaskStatus.RETRY,
              TaskStatus.REVOKED,
            ].includes(data.status)
          ) {
            dispatch(startProcessing(data.task_id));

            setTimeout(() => {
              dispatch(finishProcessing(data.task_id));
            }, 30000);
          }

          queryClient.setQueryData<TaskDetails[]>(
            ["session-tasks", sessionId, [], true],
            (old = []) => {
              const idx = old.findIndex((t) => t.task_id === data.task_id);
              if (idx >= 0) {
                const currentTask = old[idx];
                // Prevent regression: If task is already finished, don't revert to active
                // unless it's a legitimate RETRY (which we handle) or user action
                const isFinished = !ACTIVE_TASK_STATUSES.has(currentTask.status);
                const isIncomingActive = ACTIVE_TASK_STATUSES.has(data.status);
                
                if (isFinished && isIncomingActive) {
                   return old;
                }

                const updated = [...old];
                updated[idx] = { ...updated[idx], ...data };
                return updated;
              } else {
              if (data.status === TaskStatus.PENDING) {
                return [...old, data];
              }
              }
              return old;
            }
          );

          if (data.status === TaskStatus.REVOKED) {
            addToast({
              title: "Task Canceled",
              color: "success",
              description: `Task ${data.task_id} has been successfully canceled.`,
            });
          }
          break;

        case SSEEventType.AGENT_TASK_COMPLETED:
          dispatch(finishProcessing(data.task_id));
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
    (t) => ACTIVE_TASK_STATUSES.has(t.status) || processingTasks[t.task_id]
  );

  return (
    <>
      {visibleTasks.map((task) => {
        const isProcessingResults = processingTasks[task.task_id];

        return (
          <div
            key={task.task_id}
            className="flex items-start gap-2 justify-start transition-all duration-300 ease-in-out"
          >
            <div className="w-6 h-6 flex-shrink-0 mt-1">
              <BrandLoading />
            </div>
            <div className="w-full max-w-md border rounded-xl p-4 shadow-sm bg-yellow-50 border-yellow-200 text-yellow-800 mb-2">
              <div className="font-medium mb-2">Task In Progress</div>
              {task.description && (
                <div className="text-sm mb-2">
                  <span className="font-semibold">Description:</span>{" "}
                  {task.description}
                </div>
              )}
              <div className="text-sm mb-3">
                <span className="font-semibold">Status:</span>{" "}
                {task.status}
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <span>
                  {isProcessingResults
                    ? "Generating response based on results…"
                    : task.message ?? "Please wait while this finishes…"}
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
