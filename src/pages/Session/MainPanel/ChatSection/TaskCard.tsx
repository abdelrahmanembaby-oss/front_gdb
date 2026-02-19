import React from "react";
import { FaCheckCircle, FaCircleNotch, FaExclamationCircle, FaRegCircle } from "react-icons/fa";
import BrandLoading from "../../../../components/BrandLoading";
import { TaskStatus } from "../../../../constants/taskStatus";
import type { TaskDetails } from "../../../../types/api.types";
import type { TaskStep } from "../../../../types/chat.types";
import { getTaskProgress } from "@/utils/taskUtils";

interface TaskCardProps {
  parent: TaskDetails;
  dbChildren: TaskDetails[];
  stepChildren: TaskStep[];
  isSummarizing: boolean;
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

const TaskCard: React.FC<TaskCardProps> = ({ parent, dbChildren, stepChildren, isSummarizing }) => {
  const hasChildren = dbChildren.length > 0 || stepChildren.length > 0;
  const parentProgress = getTaskProgress(parent);

  return (
    <div className="flex items-start gap-2 justify-start animate-in fade-in slide-in-from-left-4 duration-500">
      <div className="w-6 h-6 flex-shrink-0 mt-1">
        <BrandLoading />
      </div>

      <div className="w-full max-w-2xl border border-slate-200 rounded-2xl shadow-sm bg-white overflow-hidden rounded-bl-none">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-50/50 border-b border-slate-100 flex justify-between items-center">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              {parent.tool_type === "workflow" ? "Workflow" : "Tool"}
            </span>
            <span className="font-semibold text-slate-800">
              {parent.name.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}
            </span>
          </div>
          {parentProgress > 0 && !isSummarizing && (
            <div className="px-2 py-1 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold">
              {parentProgress}%
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          {/* Summarizing state — replaces all task content */}
          {isSummarizing ? (
            <div className="flex items-center gap-3 py-1">
              <FaCircleNotch className="animate-spin text-slate-400 flex-shrink-0" size={14} />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-slate-700">Generating response based on results</span>
                <span className="text-xs text-slate-400">Hang tight, almost there…</span>
              </div>
            </div>
          ) : (
            <>
              {parent.description && (
                <p className="text-sm text-slate-600 italic border-l-2 border-slate-200 pl-3">
                  {parent.description}
                </p>
              )}

              {/* Steps Timeline — workflows only */}
              {parent.tool_type === "workflow" && hasChildren && (
                <div className="relative pl-2 pt-2">
                  <div className="absolute left-[15px] top-4 bottom-4 w-[2px] bg-slate-100" />
                  <div className="space-y-5">
                    {dbChildren.sort((a, b) => a.task_id - b.task_id).map((child, idx) => (
                      <div
                        key={child.task_id}
                        className="relative flex items-start gap-4 animate-in fade-in slide-in-from-left-2 duration-300"
                        style={{ animationDelay: `${idx * 60}ms`, animationFillMode: "both" }}
                      >
                        <div className="relative z-10 bg-white p-0.5 rounded-full mt-1">
                          {renderStatusIcon(child.status)}
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className={`text-sm font-medium ${child.status === TaskStatus.PROGRESS ? "text-blue-600" : "text-slate-700"}`}>
                              {child.name.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}
                            </span>
                            {child.status === TaskStatus.SUCCESS && (
                              <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded uppercase">Done</span>
                            )}
                          </div>
                          <span className="text-xs text-slate-500">
                            {child.progress_message || (child.status === TaskStatus.SUCCESS ? "Completed successfully" : "Waiting…")}
                          </span>
                        </div>
                      </div>
                    ))}

                    {stepChildren.map((step, idx) => (
                      <div
                        key={step.step_id}
                        className="relative flex items-start gap-4 animate-in fade-in slide-in-from-left-2 duration-300"
                        style={{ animationDelay: `${idx * 60}ms`, animationFillMode: "both" }}
                      >
                        <div className="relative z-10 bg-white p-0.5 rounded-full mt-1">
                          {renderStatusIcon(step.status)}
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className={`text-sm font-medium ${step.status === "progress" ? "text-blue-600" : "text-slate-700"}`}>
                              {step.step_name}
                            </span>
                            {step.status === "success" && (
                              <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded uppercase">Done</span>
                            )}
                          </div>
                          <span className="text-xs text-slate-500">
                            {step.message || (step.status === "success" ? "Completed successfully" : "Running…")}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Skeleton placeholder while waiting for first step */}
              {parent.tool_type === "workflow" && !hasChildren && (
                <div className="relative pl-2 pt-2">
                  <div className="absolute left-[15px] top-4 bottom-4 w-[2px] bg-slate-100" />
                  <div className="space-y-5">
                    {[0, 1].map((i) => (
                      <div key={i} className="flex items-start gap-4 animate-pulse" style={{ opacity: 1 - i * 0.3 }}>
                        <div className="w-3.5 h-3.5 rounded-full bg-slate-200 mt-1 flex-shrink-0" />
                        <div className="flex flex-col gap-1.5 flex-1">
                          <div className="h-3 bg-slate-100 rounded-full" style={{ width: `${55 + i * 20}%` }} />
                          <div className="h-2.5 bg-slate-50 rounded-full w-1/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status bar for tools or workflow before steps arrive */}
              {(parent.tool_type !== "workflow" || !hasChildren) && (
                <div className="flex items-center gap-3 text-sm text-slate-500 bg-slate-50 p-3 rounded-xl border border-dashed border-slate-200">
                  <FaCircleNotch className={`animate-spin flex-shrink-0 ${parent.status === TaskStatus.PROGRESS ? "text-blue-400" : "text-slate-300"}`} />
                  <span>
                    {parent.progress_message || (parent.tool_type === "workflow" ? "Initializing workflow…" : "Executing tool…")}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default TaskCard;
