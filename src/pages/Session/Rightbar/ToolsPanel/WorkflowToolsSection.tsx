import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../../../../axios/Axios";
import type { PaginatedToolResponse } from "../../../../types/api.types";

interface WorkflowToolsSectionProps {
  searchQuery?: string;
}

const WorkflowToolsSection: React.FC<WorkflowToolsSectionProps> = ({ searchQuery = "" }) => {
  const { data: workflowToolsData, isLoading } = useQuery({
    queryKey: ["tools", "workflow"],
    queryFn: async () => {
      const res = await api.get<PaginatedToolResponse>("/dev/tool", {
        params: { type: "workflow", visibility: "user" },
      });
      return res.data;
    },
  });

  const workflows = workflowToolsData?.items || [];

  const filteredWorkflows = useMemo(() => {
    if (!searchQuery.trim()) {
      return workflows;
    }
    const query = searchQuery.toLowerCase();
    return workflows.filter((workflow) => {
      const label = workflow.display_name || workflow.name;
      return label.toLowerCase().includes(query);
    });
  }, [workflows, searchQuery]);

  if (isLoading) {
    return (
      <p className="text-gray-400 text-sm">
        Loading workflow tools...
      </p>
    );
  }

  if (filteredWorkflows.length === 0) {
    return (
      <p className="text-gray-400 text-sm">
        {searchQuery.trim() ? "No results found." : "No workflow tools available."}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {filteredWorkflows.map((workflow) => (
        <button
          key={workflow.id}
          className="text-xs w-full text-left p-1.5 border border-gray-200 rounded-lg hover:bg-gray-50"
        >
          {workflow.display_name || workflow.name}
        </button>
      ))}
    </div>
  );
};

export default WorkflowToolsSection;
