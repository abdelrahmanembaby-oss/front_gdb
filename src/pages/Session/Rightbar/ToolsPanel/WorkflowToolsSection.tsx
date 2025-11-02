import React from "react";
import { workflows } from "../../../../utils/data";

const WorkflowToolsSection: React.FC = () => {
  return (
    <div>
      <h3 className="text-md font-semibold mb-2">Workflow Tools</h3>
      <div className="space-y-2">
        {workflows.map((workflow, i) => (
          <button
            key={i}
            className="text-sm w-full text-left p-2 border border-gray-200 rounded-lg hover:bg-gray-50"
          >
            {workflow}
          </button>
        ))}
      </div>
    </div>
  );
};

export default WorkflowToolsSection;
