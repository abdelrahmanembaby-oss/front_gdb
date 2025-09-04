import React from "react";
import ThreeDotsLoading from "../../../components/ThreeDotsLoading";
import type { TaskDetails } from "../../../types/TaskDetails";

interface TaskInProgressProps {
    task: TaskDetails;
}

const TaskInProgress: React.FC<TaskInProgressProps> = ({ task }) => {
    return (
        <div className="flex justify-start">
            <div className="w-full max-w-md bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-4 shadow-sm">
                <div className="font-medium mb-2">Background task in progress</div>
                <div className="text-sm mb-2">
                    <span className="font-semibold">Description:</span>{" "}
                    {task.description || "Running task..."}
                </div>
                <div className="text-sm mb-3">
                    <span className="font-semibold">Status:</span> {task.status}
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                    <ThreeDotsLoading />
                    <span>Please wait while this finishes…</span>
                </div>
            </div>
        </div>
    );
};

export default TaskInProgress;
