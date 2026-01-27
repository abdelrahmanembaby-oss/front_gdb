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
import { getTaskMetadata, getTaskProgress } from "@/utils/taskUtils";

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
      const task = msg.data;
      if (!task) return;

      switch (msg.type) {
        case SSEEventType.TASK_STATE:
          // Only show "processing results" for agent tool calls (tasks with toolcall_id)
          // Internal tasks (standardize_raster, etc.) don't trigger agent responses
          if (
            task.toolcall_id &&
            ![
              TaskStatus.PENDING,
              TaskStatus.PROGRESS,
              TaskStatus.RETRY,
              TaskStatus.REVOKED,
            ].includes(task.status)
          ) {
            dispatch(startProcessing(task.task_id));

            setTimeout(() => {
              dispatch(finishProcessing(task.task_id));
            }, 30000);
          }

          queryClient.setQueryData<TaskDetails[]>(
            ["session-tasks", sessionId, [], true],
            (old = []) => {
              const idx = old.findIndex((t) => t.task_id === task.task_id);
              if (idx >= 0) {
                const currentTask = old[idx];
                // Prevent regression: If task is already finished, don't revert to active
                // unless it's a legitimate RETRY (which we handle) or user action
                const isFinished = !ACTIVE_TASK_STATUSES.has(currentTask.status);
                const isIncomingActive = ACTIVE_TASK_STATUSES.has(task.status);
                
                if (isFinished && isIncomingActive) {
                   return old;
                }

                const updated = [...old];
                updated[idx] = { ...updated[idx], ...task };
                return updated;
              } else {
              if (task.status === TaskStatus.PENDING) {
                return [...old, task];
              }
              }
              return old;
            }
          );

          if (task.status === TaskStatus.REVOKED) {
            addToast({
              title: "Task Canceled",
              color: "success",
              description: `Task ${task.task_id} has been successfully canceled.`,
            });
          }
          break;

        case SSEEventType.AGENT_TASK_COMPLETED:
          dispatch(finishProcessing(task.task_id));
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
        const progress = getTaskProgress(task);
        const filename = getTaskMetadata(task, "filename");

        return (
          <div
            key={task.task_id}
            className="flex items-start gap-2 justify-start transition-all duration-300 ease-in-out"
          >
            <div className="w-6 h-6 flex-shrink-0 mt-1">
              <BrandLoading />
            </div>
            <div className="w-full max-w-md border rounded-xl p-4 shadow-sm bg-yellow-50 border-yellow-200 text-yellow-800 mb-2">
              <div className="font-medium mb-2">
                {task.name === "standardize_raster" ? "Optimizing Raster" : 
                 task.name === "convert_to_pmtiles" ? "Preparing Map" : 
                 "Task In Progress"}
              </div>
              {filename && (
                <div className="text-sm mb-2">
                  <span className="font-semibold">File:</span> {filename}
                </div>
              )}
              {task.description && (
                <div className="text-sm mb-2 italic text-gray-600">
                  {task.description}
                </div>
              )}
              <div className="text-sm mb-3">
                <span className="font-semibold">Status:</span> {task.status} {progress > 0 ? `(${progress}%)` : ""}
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <span>
                  {isProcessingResults
                    ? "Generating response based on results…"
                    : task.progress_message ?? "Please wait while this finishes…"}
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