import React from "react";
import { FaCircleNotch, FaClock } from "react-icons/fa";
import BrandLoading from "../../../../components/BrandLoading";
import { TaskStatus } from "../../../../constants/taskStatus";
import type { TaskDetails } from "../../../../types/api.types";

interface TaskCardProps {
  parent: TaskDetails;
  processingPhase?: "active" | "task_complete" | "resuming";
  streamConnected?: boolean;
}

const TaskCard: React.FC<TaskCardProps> = ({ parent, processingPhase, streamConnected = true }) => {
  const isResuming = processingPhase === "resuming";
  const isTaskComplete = processingPhase === "task_complete";

  const taskLabel = "Prompt execution in progress...";
  const isBatchJob = parent.executor === "batch";
  const allocatedMemMib = parent.allocated_mem_mib ?? 0;
  const isHeavyJob = allocatedMemMib >= 24 * 1024; // 24GB in MiB

  const showWaitWarning = (isBatchJob || isHeavyJob) && !isTaskComplete && !isResuming;

  // Phase-mapped display percent:
  // PENDING=5%, PROGRESS(no real percent)=15%, real percent maps 0-100 → 15-90%, task_complete/resuming=100%
  const displayPercent = (isTaskComplete || isResuming)
    ? 100
    : parent.progress_percent != null
      ? 15 + (parent.progress_percent / 100) * 75
      : parent.status === TaskStatus.PROGRESS
        ? 15
        : 5;

  return (
    <div className="flex items-start gap-2 justify-start animate-in fade-in slide-in-from-left-4 duration-500">
      <div className="w-6 h-6 flex-shrink-0 mt-1">
        <BrandLoading />
      </div>

      <div className="w-full max-w-2xl border border-slate-200 rounded-2xl shadow-sm bg-white overflow-hidden rounded-bl-none">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-50/50 border-b border-slate-100 flex justify-between items-center">
          <span className="font-semibold text-slate-800">{taskLabel}</span>
          {!isTaskComplete && !isResuming && (
            <span className="text-xs font-medium text-blue-500 tabular-nums">
              {Math.round(displayPercent)}%
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          {/* Resuming / analysis-complete state */}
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

          {/* Status bar — shown while actively executing */}
          {!isTaskComplete && !isResuming && (
            <div className="flex items-center gap-3 text-sm text-slate-500 bg-slate-50 p-3 rounded-xl border border-dashed border-slate-200">
              <FaCircleNotch className="animate-spin flex-shrink-0 text-blue-400" />
              <span>Working on it…</span>
            </div>
          )}

          {/* Batch job or Heavy job notice — heavy compute, long wait expected */}
          {showWaitWarning && (
            <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              <FaClock className="flex-shrink-0" size={12} />
              <span>This may take several minutes. Feel free to wait or check back later.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TaskCard;
