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
  const dispatch = useDispatch();
  const processingTasks = useSelector(selectProcessingTasks);
  
  // 🔹 Use standardized polling for active tasks
  const { data: tasks = [] } = useSessionTasks(
    sessionId, 
    [], 
    true, 
    30000 // Poll every 30s when visible
  );
  
  const { subscribe } = useSSE();
  const queryClient = useQueryClient();

  const handleSSEMessage = useCallback(
    (msg: SSEMessage) => {
      const task = msg.data;
      if (!task) return;

      switch (msg.type) {
        case SSEEventType.TASK_STATE:
          if (!task.toolcall_id) return;

          if (
            ![
              TaskStatus.PENDING,
              TaskStatus.PROGRESS,
              TaskStatus.CANCELLED,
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

          if (task.status === TaskStatus.CANCELLED) {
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

  // 🔹 Build Hierarchy
  const taskMap = new Map<number, TaskDetails>();
  visibleTasks.forEach(t => taskMap.set(t.task_id, t));

  const rootTasks = visibleTasks.filter(t => !t.parent_id || !taskMap.has(t.parent_id));
  const childrenMap = new Map<number, TaskDetails[]>();
  visibleTasks.forEach(t => {
    if (t.parent_id && taskMap.has(t.parent_id)) {
      const children = childrenMap.get(t.parent_id) || [];
      children.push(t);
      childrenMap.set(t.parent_id, children);
    }
  });

  const renderTask = (task: TaskDetails, depth: number = 0) => {
    const isProcessingResults = processingTasks[task.task_id];
    const progress = getTaskProgress(task);
    const filename = getTaskMetadata(task, "filename");
    const assetId = getTaskMetadata(task, "asset_id");
    const children = childrenMap.get(task.task_id) || [];

    return (
      <div key={task.task_id} className="flex flex-col">
        <div
          className={`flex items-start gap-2 justify-start transition-all duration-300 ease-in-out mb-2 ${depth > 0 ? 'ml-8' : ''}`}
        >
          <div className="w-6 h-6 flex-shrink-0 mt-1">
            <BrandLoading />
          </div>
          <div className={`w-full max-w-md border rounded-xl p-4 shadow-sm ${depth > 0 ? 'bg-white border-slate-200 text-slate-800' : 'bg-yellow-50 border-yellow-200 text-yellow-800'}`}>
            <div className="font-medium mb-2 flex justify-between items-center">
              <span>
                {task.name === "preprocess_asset" ? "Optimizing Asset" : 
                 task.name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </span>
              {depth > 0 && <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded uppercase font-bold text-slate-500">Sub-task</span>}
            </div>
            {(filename || assetId) && (
              <div className="text-sm mb-2">
                <span className="font-semibold">Dataset:</span> {filename || assetId}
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
        {children.length > 0 && (
          <div className="border-l-2 border-slate-100 ml-3 mb-4">
            {children.map(c => renderTask(c, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {rootTasks.map(task => renderTask(task))}
    </>
  );
};

export default RunningTasks;