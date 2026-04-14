import React, { useEffect, useRef, useState } from "react";
import { FaCheckCircle, FaCircleNotch, FaExclamationCircle, FaRegCircle } from "react-icons/fa";
import BrandLoading from "../../../../components/BrandLoading";
import { TaskStatus } from "../../../../constants/taskStatus";
import type { TaskDetails } from "../../../../types/api.types";
import type { TaskStep } from "../../../../types/chat.types";
import { getTaskProgress } from "@/utils/taskUtils";

const BOOT_STAGES = [
  { message: "Submitting task…", duration: 5000 },
  { message: "Setting up the environment…", duration: 15000 },
  { message: "Environment ready — starting execution…", duration: 10000 },
  { message: "This may take a few minutes — running in the background.", duration: Infinity },
] as const;

type TimelineItem =
  | { kind: "step"; key: string; order: number; data: TaskStep }
  | { kind: "task"; key: string; order: number; data: TaskDetails };

interface TaskCardProps {
  parent: TaskDetails;
  dbChildren: TaskDetails[];
  stepChildren: TaskStep[];
  processingPhase?: "active" | "task_complete" | "resuming";
  streamConnected?: boolean;
  itemOrderMap: Record<string, number>; // step_id | task_id → arrival order
}

const renderStatusIcon = (status: string) => {
  switch (status) {
    case TaskStatus.SUCCESS:
    case "success":
      return <FaCheckCircle className="text-green-500" size={14} />;
    case TaskStatus.FAILURE:
    case "failure":
      return <FaExclamationCircle className="text-red-500" size={14} />;
    case TaskStatus.PROGRESS:
    case "progress":
      return <FaCircleNotch className="text-blue-500 animate-spin" size={14} />;
    default:
      return <FaRegCircle className="text-slate-300" size={14} />;
  }
};

const TaskCard: React.FC<TaskCardProps> = ({ parent, dbChildren, stepChildren, processingPhase, streamConnected = true, itemOrderMap }) => {
  const hasChildren = dbChildren.length > 0 || stepChildren.length > 0;
  const parentProgress = getTaskProgress(parent);
  const isResuming = processingPhase === "resuming";
  const isTaskComplete = processingPhase === "task_complete";

  // Cold boot staged animation — only runs while PENDING with no steps yet
  const [bootStage, setBootStage] = useState(0);
  const bootTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isPendingWithNoSteps = parent.status === TaskStatus.PENDING && !hasChildren && !isTaskComplete && !isResuming;

  useEffect(() => {
    if (!isPendingWithNoSteps) {
      // Clear timers and reset when we get real steps
      bootTimersRef.current.forEach(clearTimeout);
      bootTimersRef.current = [];
      setBootStage(0);
      return;
    }

    let elapsed = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    BOOT_STAGES.slice(0, -1).forEach((stage, idx) => {
      elapsed += stage.duration;
      timers.push(setTimeout(() => setBootStage(idx + 1), elapsed));
    });
    bootTimersRef.current = timers;

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [isPendingWithNoSteps]);

  // Merge steps and child tasks into a single timeline sorted by arrival order
  const timeline: TimelineItem[] = [
    ...stepChildren.map((s) => ({
      kind: "step" as const,
      key: s.step_id,
      order: itemOrderMap[s.step_id] ?? 9999,
      data: s,
    })),
    ...dbChildren.map((t) => ({
      kind: "task" as const,
      key: t.task_id,
      order: itemOrderMap[t.task_id] ?? 9999,
      data: t,
    })),
  ].sort((a, b) => a.order - b.order);

  const activeStepPercent =
    stepChildren.find((step) => step.status === "progress" && step.percent != null)?.percent ?? null;
  const displayProgress =
    parentProgress > 0
      ? parentProgress
      : activeStepPercent != null
        ? Number(activeStepPercent)
        : 0;

  return (
    <div className="flex items-start gap-2 justify-start animate-in fade-in slide-in-from-left-4 duration-500">
      <div className="w-6 h-6 flex-shrink-0 mt-1">
        <BrandLoading />
      </div>

      <div className="w-full max-w-2xl border border-slate-200 rounded-2xl shadow-sm bg-white overflow-hidden rounded-bl-none">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-50/50 border-b border-slate-100 flex justify-between items-center">
          <div className="flex flex-col">
            <span className="font-semibold text-slate-800">
              Processing...
            </span>
          </div>
          {!hasChildren && displayProgress > 0 && !isResuming && !isTaskComplete && (
            <div className="px-2 py-1 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold">
              {Math.round(displayProgress)}%
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          {/* Steps Timeline */}
          {hasChildren && (
            <div className="relative pl-2 pt-2">
              <div className="absolute left-[15px] top-4 bottom-4 w-[2px] bg-slate-100" />
              <div className="space-y-5">
                {timeline.map((item, idx) => {
                  const isRunning =
                    item.kind === "step"
                      ? item.data.status === "progress"
                      : item.data.status === TaskStatus.PROGRESS;
                  const isDone =
                    item.kind === "step"
                      ? item.data.status === "success"
                      : item.data.status === TaskStatus.SUCCESS;
                  const label =
                    item.kind === "step"
                      ? item.data.step_name
                      : item.data.name.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
                  const sublabel =
                    item.kind === "step"
                      ? item.data.message || (isDone ? "Completed successfully" : "Running…")
                      : item.data.progress_message || (isDone ? "Completed successfully" : "Waiting…");
                  const status = item.kind === "step" ? item.data.status : item.data.status;

                  return (
                    <div
                      key={item.key}
                      className="relative flex items-start gap-4 animate-in fade-in slide-in-from-left-2 duration-300"
                      style={{ animationDelay: `${idx * 60}ms`, animationFillMode: "both" }}
                    >
                      <div className="relative z-10 bg-white p-0.5 rounded-full mt-1">
                        {renderStatusIcon(status)}
                      </div>
                      <div className="flex flex-col gap-0.5 flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-medium ${isRunning ? "text-blue-600" : "text-slate-700"}`}>
                            {label}
                          </span>
                          {isDone && (
                            <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded uppercase">Done</span>
                          )}
                          {/* Show child task progress inline */}
                          {item.kind === "task" && isRunning && item.data.progress_percent != null && (
                            <span className="text-[10px] font-bold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded">
                              {Math.round(item.data.progress_percent)}%
                            </span>
                          )}
                          {item.kind === "step" && isRunning && item.data.percent != null && (
                            <span className="text-[10px] font-bold text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded">
                              {Math.round(item.data.percent)}%
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500">{sublabel}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Summarizing state — appended to the bottom during resumption */}
          {(isTaskComplete || isResuming) && (
            <div className="flex items-center gap-3 py-1 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <FaCircleNotch className="animate-spin text-slate-400 flex-shrink-0" size={14} />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-slate-700">
                  {isResuming ? "Generating response…" : "Analysis complete"}
                </span>
                <span className="text-xs text-slate-400">
                  {isResuming
                    ? (streamConnected ? "Preparing your results…" : "Connection lost. Reconnecting…")
                    : "Preparing the response…"}
                </span>
              </div>
            </div>
          )}

          {/* Status bar: pre-steps fallback for tools and workflows (only shown if not finishing) */}
          {!hasChildren && !isTaskComplete && !isResuming && (
            <div className="space-y-3">
              {isPendingWithNoSteps ? (
                // Cold boot animated stages
                <div className="space-y-2">
                  <div
                    key={bootStage}
                    className="flex items-center gap-3 text-sm text-slate-600 bg-slate-50 px-4 py-3 rounded-xl border border-dashed border-slate-200 animate-in fade-in slide-in-from-bottom-1 duration-500"
                  >
                    <FaCircleNotch className="animate-spin flex-shrink-0 text-blue-400" />
                    <span>{BOOT_STAGES[bootStage].message}</span>
                  </div>
                  {/* Indeterminate progress bar */}
                  <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-300 rounded-full animate-[shimmer_2s_ease-in-out_infinite]" style={{ width: "40%", animation: "pulse 1.5s ease-in-out infinite alternate" }} />
                  </div>
                  {/* Stage dots */}
                  <div className="flex gap-1.5 justify-end pr-1">
                    {BOOT_STAGES.slice(0, -1).map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 w-1.5 rounded-full transition-colors duration-700 ${i <= bootStage ? "bg-blue-400" : "bg-slate-200"}`}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                // Active progress message (PROGRESS status with a message)
                <div className="flex items-center gap-3 text-sm text-slate-500 bg-slate-50 p-3 rounded-xl border border-dashed border-slate-200">
                  <FaCircleNotch className="animate-spin flex-shrink-0 text-blue-400" />
                  <span>{parent.progress_message || "Working on it…"}</span>
                </div>
              )}
            </div>
          )}

          {hasChildren && parent.progress_message && parent.status === TaskStatus.PROGRESS && !isTaskComplete && !isResuming && (
            <div className="flex items-center gap-2 text-xs text-slate-400 pt-1 pl-1">
              <FaCircleNotch className="animate-spin flex-shrink-0" size={10} />
              <span>{parent.progress_message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TaskCard;
