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
import { getTaskProgress } from "@/utils/taskUtils";
import { FaCheckCircle, FaExclamationCircle, FaCircleNotch, FaRegCircle } from "react-icons/fa";

interface RunningTasksProps {
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
}

const RunningTasks: React.FC<RunningTasksProps> = ({ setMessages }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const processingTasks = useSelector(selectProcessingTasks);
  
  const { data: tasks = [] } = useSessionTasks(
    sessionId, 
    [], 
    true, 
    30000 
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

  // 🔹 Logic: Group children by active parents
  const rootTasks = tasks.filter(t => !t.parent_id && (ACTIVE_TASK_STATUSES.has(t.status) || processingTasks[t.task_id]));
  const allSubTasks = tasks.filter(t => t.parent_id);

  const renderStatusIcon = (status: string) => {
    switch (status) {
      case TaskStatus.SUCCESS:
        return <FaCheckCircle className="text-green-500" size={14} />;
      case TaskStatus.FAILURE:
        return <FaExclamationCircle className="text-red-500" size={14} />;
      case TaskStatus.PROGRESS:
        return <FaCircleNotch className="text-blue-500 animate-spin" size={14} />;
      default:
        return <FaRegCircle className="text-slate-300" size={14} />;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {rootTasks.map((parent) => {
        const children = allSubTasks.filter(st => Number(st.parent_id) === Number(parent.task_id));
        const parentProgress = getTaskProgress(parent);
        
        return (
          <div key={parent.task_id} className="flex items-start gap-2 justify-start group animate-in fade-in slide-in-from-left-4 duration-500">
            <div className="w-6 h-6 flex-shrink-0 mt-1">
              <BrandLoading />
            </div>
            
            <div className="w-full max-w-2xl border rounded-2xl shadow-sm bg-white border-slate-200 overflow-hidden rounded-bl-none">
              {/* Header */}
              <div className="px-4 py-3 bg-slate-50/50 border-b border-slate-100 flex justify-between items-center">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Workflow</span>
                  <span className="font-semibold text-slate-800">
                    {parent.name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </span>
                </div>
                {parentProgress > 0 && (
                  <div className="px-2 py-1 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold">
                    {parentProgress}%
                  </div>
                )}
              </div>

              {/* Body */}
              <div className="p-4 space-y-4">
                {/* Parent Description */}
                {parent.description && (
                  <p className="text-sm text-slate-600 italic border-l-2 border-slate-200 pl-3">
                    {parent.description}
                  </p>
                )}

                {/* Sub-tasks Timeline */}
                {children.length > 0 && (
                  <div className="relative pl-2 pt-2">
                    {/* Vertical Rail */}
                    <div className="absolute left-[15px] top-4 bottom-4 w-[2px] bg-slate-100" />
                    
                    <div className="space-y-5">
                      {children.sort((a,b) => a.task_id - b.task_id).map((child) => (
                        <div key={child.task_id} className="relative flex items-start gap-4">
                          <div className="relative z-10 bg-white p-0.5 rounded-full mt-1">
                            {renderStatusIcon(child.status)}
                          </div>
                          
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-medium ${child.status === TaskStatus.PROGRESS ? 'text-blue-600' : 'text-slate-700'}`}>
                                {child.name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                              </span>
                              {child.status === TaskStatus.SUCCESS && (
                                <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded uppercase">Done</span>
                              )}
                            </div>
                            <span className="text-xs text-slate-500">
                              {child.progress_message || (child.status === TaskStatus.SUCCESS ? "Completed successfully" : "Waiting...")}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Current Main Action (if no children or if parent is just starting) */}
                {children.length === 0 && (
                  <div className="flex items-center gap-3 text-sm text-slate-500 bg-slate-50 p-3 rounded-xl border border-dashed border-slate-200">
                    <FaCircleNotch className="animate-spin text-blue-400" />
                    <span>{parent.progress_message || "Initializing workflow..."}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default RunningTasks;
