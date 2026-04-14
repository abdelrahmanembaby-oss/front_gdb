import { addToast } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { useSessionTasks } from "../../../../hooks/useSessionTasks";
import { useSSE } from "../../../../hooks/useSSE";
import {
  completeProcessing,
  finishProcessing,
  selectProcessingTasks,
  startProcessing,
  startResuming,
} from "../../../../redux/slices/sessionSlice";
import {
  ACTIVE_TASK_STATUSES,
  TaskStatus,
} from "../../../../constants/taskStatus";
import { SSEEventType } from "../../../../constants/sseEvents";
import type { Message, TaskStep } from "../../../../types/chat.types";
import type { TaskDetails } from "../../../../types/api.types";
import TaskCard from "./TaskCard";
import { useSessionControls } from "../../context/SessionContext";

type StepMap = Record<string, Record<string, TaskStep>>;
// arrival order maps — monotonic counter per parent task
type OrderMap = Record<string, Record<string, number>>; // parentId → itemKey → order

interface RunningTasksProps {
}

const RunningTasks = React.memo<RunningTasksProps>(() => {
  const { sessionId } = useSessionControls();
  const dispatch = useDispatch();
  const processingTasks = useSelector(selectProcessingTasks);
  const processingTasksRef = useRef(processingTasks);
  const [inlineSteps, setInlineSteps] = useState<StepMap>({});
  const inlineStepsRef = useRef<StepMap>({});
  const fallbackTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // tracks arrival order of steps and child tasks per parent, for correct timeline ordering
  const orderMapRef = useRef<OrderMap>({});
  const [orderMap, setOrderMap] = useState<OrderMap>({});
  const orderCounterRef = useRef<Record<string, number>>({});

  // Keep ref in sync so SSE callbacks always see current state without re-subscribing
  useEffect(() => {
    processingTasksRef.current = processingTasks;
  }, [processingTasks]);

  const { data: tasks = [] } = useSessionTasks(sessionId, [], true, 30000);
  const { subscribe, streamStatus } = useSSE();
  const queryClient = useQueryClient();

  const finalizeInlineSteps = useCallback((taskId: string, terminalStatus: string) => {
    const prev = inlineStepsRef.current;
    const taskSteps = prev[taskId];
    if (!taskSteps) return;

    let changed = false;
    const finalizedEntries = Object.entries(taskSteps).map(([stepId, step]) => {
      if (step.status !== "progress") return [stepId, step] as const;
      changed = true;
      return [
        stepId,
        {
          ...step,
          status: terminalStatus === TaskStatus.SUCCESS ? "success" : "failure",
        },
      ] as const;
    });

    if (!changed) return;

    const updated: StepMap = {
      ...prev,
      [taskId]: Object.fromEntries(finalizedEntries),
    };
    inlineStepsRef.current = updated;
    setInlineSteps(updated);
  }, []);

  const advanceInlinePhase = useCallback((taskId: string, stepId: string, stepName: string, message: string, percent?: number | null) => {
    const prev = inlineStepsRef.current;
    const currentSteps = prev[taskId] ?? {};
    const updatedTaskSteps: Record<string, TaskStep> = {};

    Object.entries(currentSteps).forEach(([existingId, step]) => {
      updatedTaskSteps[existingId] =
        step.status === "progress" && existingId !== stepId
          ? { ...step, status: "success" }
          : step;
    });

    const existingStep = currentSteps[stepId];
    const isExistingTerminal = existingStep?.status === "success" || existingStep?.status === "failure";
    if (!isExistingTerminal) {
      updatedTaskSteps[stepId] = {
        step_id: stepId,
        step_name: stepName,
        status: "progress",
        message,
        percent,
      };
    }

    const updated: StepMap = {
      ...prev,
      [taskId]: updatedTaskSteps,
    };
    inlineStepsRef.current = updated;
    setInlineSteps(updated);
  }, []);

  const updateInlineStep = useCallback((taskId: string, stepId: string, stepName: string, status: TaskStep["status"], message: string, percent?: number | null) => {
    const prev = inlineStepsRef.current;
    const existingStatus = prev[taskId]?.[stepId]?.status;
    const isTerminal = existingStatus === "success" || existingStatus === "failure";
    if (isTerminal && status !== "success" && status !== "failure") return;
    const updated: StepMap = {
      ...prev,
      [taskId]: {
        ...(prev[taskId] ?? {}),
        [stepId]: { step_id: stepId, step_name: stepName, status, message, percent },
      },
    };
    inlineStepsRef.current = updated;
    setInlineSteps(updated);
  }, []);

  const clearFallback = (taskId: string) => {
    if (fallbackTimersRef.current[taskId]) {
      clearTimeout(fallbackTimersRef.current[taskId]);
      delete fallbackTimersRef.current[taskId];
    }
  };

  const finishResumingTasks = useCallback(() => {
    Object.entries(processingTasksRef.current).forEach(([taskId, phase]) => {
      if (phase === "resuming") {
        clearFallback(taskId);
        dispatch(finishProcessing(taskId));
      }
    });
  }, [dispatch]);

  const handleSSEMessage = useCallback(
    (msg: any) => {
      // 🚀 Global User SSE Filter
      if (msg.session_id !== sessionId && msg.data?.session_id !== sessionId) {
        return;
      }

      const data = msg.data;
      if (!data) return;

      switch (msg.event_type) {
        case SSEEventType.TASK_STEP: {
          const { task_id, step_id, step_name, status, message, percent } = data;
          if (!task_id || !step_id) break;

          // Record arrival order for this step (first time only)
          const prevOrder = orderMapRef.current;
          if (!prevOrder[task_id]?.[step_id]) {
            const counter = (orderCounterRef.current[task_id] ?? 0);
            orderCounterRef.current[task_id] = counter + 1;
            const updatedOrder: OrderMap = {
              ...prevOrder,
              [task_id]: { ...(prevOrder[task_id] ?? {}), [step_id]: counter },
            };
            orderMapRef.current = updatedOrder;
            setOrderMap(updatedOrder);
          }

          if (status && status !== "progress") {
            updateInlineStep(task_id, step_id, step_name, status, message, percent);
          } else {
            advanceInlinePhase(task_id, step_id, step_name, message, percent);
          }
          break;
        }

        case SSEEventType.TASK_STATE: {
          const task = data;
          if (!task.toolcall_id && !task.parent_id) return;

          // Record arrival order for child tasks on first encounter, regardless of status.
          // Filtering to PENDING only would miss the child if that event was dropped by SSE.
          if (task.parent_id) {
            const prevOrder = orderMapRef.current;
            if (!prevOrder[task.parent_id]?.[task.task_id]) {
              const counter = (orderCounterRef.current[task.parent_id] ?? 0);
              orderCounterRef.current[task.parent_id] = counter + 1;
              const updatedOrder: OrderMap = {
                ...prevOrder,
                [task.parent_id]: { ...(prevOrder[task.parent_id] ?? {}), [task.task_id]: counter },
              };
              orderMapRef.current = updatedOrder;
              setOrderMap(updatedOrder);
            }
          }

          if (![TaskStatus.PENDING, TaskStatus.PROGRESS, TaskStatus.CANCELLED].includes(task.status)) {
            finalizeInlineSteps(task.task_id, task.status);
            dispatch(startProcessing(task.task_id));

            // 30s hard fallback if AGENT_TASK_COMPLETED never arrives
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
                if (task.status === TaskStatus.PENDING) return [...old, task];
              }
              return old;
            }
          );

          break;
        }

        case SSEEventType.AGENT_TASK_COMPLETED: {
          // Background task reached terminal state; wait for resume to actually begin.
          clearFallback(data.task_id);
          dispatch(completeProcessing(data.task_id));

          // Fallback: if resume never starts, remove the card after a grace period.
          fallbackTimersRef.current[data.task_id] = setTimeout(() => {
            dispatch(finishProcessing(data.task_id));
          }, 30000);
          break;
        }

        case SSEEventType.AGENT_RESUME_STARTED: {
          clearFallback(data.task_id);
          dispatch(startResuming(data.task_id));

          // Fallback: if visible output never starts, clear the resume card eventually.
          fallbackTimersRef.current[data.task_id] = setTimeout(() => {
            dispatch(finishProcessing(data.task_id));
          }, 15000);
          break;
        }

        case SSEEventType.AGENT_VISIBLE_RESPONSE_STARTED: {
          clearFallback(data.task_id);
          dispatch(finishProcessing(data.task_id));
          break;
        }

        case "on_tool_start": {
          // An inline tool during a resume means the agent is now producing visible
          // activity. Clear both "resuming" and "task_complete" phase cards because
          // AGENT_RESUME_STARTED and on_tool_start can arrive in the same SSE batch —
          // the ref may still show "task_complete" if the Redux update hasn't flushed yet.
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
    [advanceInlinePhase, dispatch, finalizeInlineSteps, sessionId, queryClient, updateInlineStep]
  );

  useEffect(() => {
    return subscribe(handleSSEMessage);
  }, [subscribe, handleSSEMessage]);

  useEffect(() => {
    let inlineChanged = false;
    let orderChanged = false;

    const prevInlineSteps = inlineStepsRef.current;
    const prevOrderMap = orderMapRef.current;
    const nextInlineSteps: StepMap = { ...prevInlineSteps };
    const nextOrderMap: OrderMap = { ...prevOrderMap };
    const nextCounters: Record<string, number> = { ...orderCounterRef.current };

    tasks.forEach((task) => {
      const cachedSteps = task.inline_steps ?? [];
      if (!cachedSteps.length) return;

      const hasLiveSteps = Object.keys(prevInlineSteps[task.task_id] ?? {}).length > 0;
      if (hasLiveSteps) return;

      const orderedSteps = [...cachedSteps].sort((a, b) => a.order - b.order);
      // Redis stores every phase as "progress" — only the last one is actually running.
      // Mirror the live advanceInlinePhase logic: all preceding "progress" steps are done.
      const lastProgressIdx = orderedSteps.map((s) => s.status).lastIndexOf("progress");
      nextInlineSteps[task.task_id] = Object.fromEntries(
        orderedSteps.map((step, idx) => [
          step.step_id,
          {
            step_id: step.step_id,
            step_name: step.step_name,
            status: step.status === "progress" && idx < lastProgressIdx ? "success" : step.status,
            message: step.message,
            percent: step.percent,
          },
        ])
      );
      nextOrderMap[task.task_id] = Object.fromEntries(
        orderedSteps.map((step) => [step.step_id, step.order])
      );
      nextCounters[task.task_id] = Math.max(
        nextCounters[task.task_id] ?? 0,
        orderedSteps.length
      );
      inlineChanged = true;
      orderChanged = true;
    });

    if (inlineChanged) {
      inlineStepsRef.current = nextInlineSteps;
      setInlineSteps(nextInlineSteps);
    }
    if (orderChanged) {
      orderMapRef.current = nextOrderMap;
      setOrderMap(nextOrderMap);
      orderCounterRef.current = nextCounters;
    }
  }, [tasks]);

  useEffect(() => {
    const timers = fallbackTimersRef.current;
    return () => { Object.values(timers).forEach(clearTimeout); };
  }, []);

  const rootTasks = tasks.filter(
    (t) => !t.parent_id && (ACTIVE_TASK_STATUSES.has(t.status) || processingTasks[t.task_id])
  );
  const allSubTasks = tasks.filter(t => t.parent_id);

  if (rootTasks.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {rootTasks.map((parent) => {
        const dbChildren = allSubTasks.filter(st => st.parent_id === parent.task_id);
        const stepChildren = Object.values(inlineSteps[parent.task_id] ?? {});
        const processingPhase = processingTasks[parent.task_id];

        return (
          <TaskCard
            key={parent.task_id}
            parent={parent}
            dbChildren={dbChildren}
            stepChildren={stepChildren}
            processingPhase={processingPhase}
            streamConnected={streamStatus === "connected"}
            itemOrderMap={orderMap[parent.task_id] ?? {}}
          />
        );
      })}
    </div>
  );
});

RunningTasks.displayName = "RunningTasks";

export default RunningTasks;
