import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../../../../axios/Axios";
import type { PaginatedToolResponse } from "../../../../types/api.types";

interface GeoToolsSectionProps {
  searchQuery?: string;
}

const GeoToolsSection: React.FC<GeoToolsSectionProps> = ({ searchQuery = "" }) => {
  const { data: toolsData, isLoading } = useQuery({
    queryKey: ["tools", "tool"],
    queryFn: async () => {
      const res = await api.get<PaginatedToolResponse>("/dev/tool", {
        params: { type: "tool", visibility: "user" },
      });
      return res.data;
    },
  });

  const tools = toolsData?.items || [];

  const filteredTools = useMemo(() => {
    if (!searchQuery.trim()) {
      return tools;
    }
    const query = searchQuery.toLowerCase();
    return tools.filter((tool) => {
      const label = tool.display_name || tool.name;
      return label.toLowerCase().includes(query);
    });
  }, [tools, searchQuery]);

  if (isLoading) {
    return (
      <div className="border border-gray-200 rounded-lg h-24 flex items-center justify-center text-gray-400">
        Loading tools...
      </div>
    );
  }

  if (filteredTools.length === 0) {
    return (
      <div className="border border-gray-200 rounded-lg h-24 flex items-center justify-center text-gray-400">
        {searchQuery.trim() ? "No results found." : "No tools yet"}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {filteredTools.map((tool) => (
        <button
          key={tool.id}
          className="text-xs w-full text-left p-1.5 border border-gray-200 rounded-lg hover:bg-gray-50"
        >
          {tool.display_name || tool.name}
        </button>
      ))}
    </div>
  );
};

export default GeoToolsSection;
