import React from "react";
import ThreeDotsLoading from "../../../components/ThreeDotsLoading";
import type { TaskDetails } from "../../../types/TaskDetails";

interface TaskInProgressProps {
  task: TaskDetails;
}

const TaskInProgress: React.FC<TaskInProgressProps> = ({ task }) => {
  let statusMessage: React.ReactNode;

  switch (task.status) {
    case "PENDING":
    case "PROGRESS":
    case "RETRY":
      statusMessage = (
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <ThreeDotsLoading />
          <span>Please wait while this finishes…</span>
        </div>
      );
      break;
    case "REVOKED":
      statusMessage = (
        <div className="text-sm text-yellow-800">
          Task was cancelled by the user.
        </div>
      );
      break;
    case "FAILURE":
      statusMessage = (
        <div className="text-sm text-red-700">
          Task failed.
          {/* {task.meta?.error && (
            <div className="mt-1 text-gray-700 whitespace-pre-wrap">
              {task.meta.error}
            </div>
          )} */}
        </div>
      );
      break;
    case "SUCCESS":
      statusMessage = (
        <div className="text-sm text-green-700">
          Task completed successfully.
          {task.result && (
            <div className="mt-1 text-gray-700 whitespace-pre-wrap">
              {task.result?.message}
            </div>
          )}
        </div>
      );
      break;
    default:
      statusMessage = (
        <div className="text-sm text-gray-600">Status: {task.status}</div>
      );
  }

  return (
    <div className="flex justify-start">
      <div
        className="w-full max-w-md border rounded-xl p-4 shadow-sm
                    bg-yellow-50 border-yellow-200 text-yellow-800"
      >
        <div className="font-medium mb-2">Background Task</div>
        <div className="text-sm mb-2">
          <span className="font-semibold">Description:</span>{" "}
          {task.description || "Running task..."}
        </div>
        <div className="text-sm mb-3">
          <span className="font-semibold">Status:</span> {task.status}
        </div>
        {statusMessage}
      </div>
    </div>
  );
};

export default TaskInProgress;
