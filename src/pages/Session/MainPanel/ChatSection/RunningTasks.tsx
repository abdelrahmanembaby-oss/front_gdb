import { useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import { useSSE } from "../../../../hooks/useSSE";
import {
  completeProcessing,
  finishProcessing,
  selectProcessingTasks,
  startProcessing,
} from "../../../../redux/slices/sessionSlice";
import {
  ACTIVE_TASK_STATUSES,
  TaskStatus,
} from "../../../../constants/taskStatus";
import { SSEEventType } from "../../../../constants/sseEvents";
import type { TaskDetails } from "../../../../types/api.types";
import TaskCard from "./TaskCard";
import { useSessionControls } from "../../context/SessionContext";

const RunningTasks = React.memo(() => {
  const { sessionId } = useSessionControls();
  const dispatch = useDispatch();
  const processingTasks = useSelector(selectProcessingTasks);
  const processingTasksRef = useRef(processingTasks);
  const fallbackTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    processingTasksRef.current = processingTasks;
  }, [processingTasks]);

  const { data: tasks = [] } = useSessionTasks(sessionId, [], true, 30000);
  const { subscribe, streamStatus } = useSSE();
  const queryClient = useQueryClient();

  const clearFallback = (taskId: string) => {
    if (fallbackTimersRef.current[taskId]) {
      clearTimeout(fallbackTimersRef.current[taskId]);
      delete fallbackTimersRef.current[taskId];
    }
  };

  const handleSSEMessage = useCallback(
    (msg: any) => {
      if (msg.session_id !== sessionId && msg.data?.session_id !== sessionId) {
        return;
      }

      const data = msg.data;
      if (!data) return;

      switch (msg.event_type) {
        case SSEEventType.TASK_STATE: {
          const task = data;
          if (!task.toolcall_id && !task.parent_id) return;

          if (![TaskStatus.PENDING, TaskStatus.PROGRESS, TaskStatus.CANCELLED].includes(task.status)) {
            const currentPhase = processingTasksRef.current[task.task_id];
            if (!currentPhase || currentPhase === "active") {
              dispatch(startProcessing(task.task_id));
            }

            if (!fallbackTimersRef.current[task.task_id]) {
              fallbackTimersRef.current[task.task_id] = setTimeout(() => {
                dispatch(finishProcessing(task.task_id));
              }, 30000);
            }
          }

          queryClient.setQueryData<TaskDetails[]>(
            ["session-tasks", sessionId, [], true],
            (old = []) => {
              const idx = old.findIndex((t) => t.task_id === task.task_id);
              if (idx >= 0) {
                const currentTask = old[idx];
                if (!ACTIVE_TASK_STATUSES.has(currentTask.status) && ACTIVE_TASK_STATUSES.has(task.status)) {
                  return old;
                }
                const updated = [...old];
                updated[idx] = { ...updated[idx], ...task };
                return updated;
              } else {
                return [...old, task];
              }
            }
          );

          break;
        }

        case SSEEventType.AGENT_TASK_COMPLETED: {
          clearFallback(data.task_id);
          dispatch(completeProcessing(data.task_id));

          fallbackTimersRef.current[data.task_id] = setTimeout(() => {
            dispatch(finishProcessing(data.task_id));
          }, 30000);
          break;
        }

        case SSEEventType.AGENT_RESUME_STARTED: {
          clearFallback(data.task_id);
          dispatch(finishProcessing(data.task_id));
          break;
        }

        case "on_tool_start": {
          Object.entries(processingTasksRef.current).forEach(([taskId, phase]) => {
            if (phase === "resuming" || phase === "task_complete") {
              clearFallback(taskId);
              dispatch(finishProcessing(taskId));
            }
          });
          break;
        }

        default:
          break;
      }
    },
    [dispatch, sessionId, queryClient]
  );

  useEffect(() => {
    return subscribe(handleSSEMessage);
  }, [subscribe, handleSSEMessage]);

  useEffect(() => {
    const timers = fallbackTimersRef.current;
    return () => { Object.values(timers).forEach(clearTimeout); };
  }, []);

  const rootTasks = tasks.filter(
    (t) => !t.parent_id && (ACTIVE_TASK_STATUSES.has(t.status) || processingTasks[t.task_id])
  );

  if (rootTasks.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {rootTasks.map((parent) => (
        <TaskCard
          key={parent.task_id}
          parent={parent}
          processingPhase={processingTasks[parent.task_id]}
          streamConnected={streamStatus === "connected"}
        />
      ))}
    </div>
  );
});

RunningTasks.displayName = "RunningTasks";

export default RunningTasks;
