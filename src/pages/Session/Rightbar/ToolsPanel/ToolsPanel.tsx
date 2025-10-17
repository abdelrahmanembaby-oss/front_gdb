import React from "react";
import { FiX } from "react-icons/fi";
import type { PanelType } from "../../../../types/PanelType";
import { workflows } from "../../../../utils/data";

interface ToolsPanelProps {
  togglePanel: (panel: PanelType | null) => void;
}

const ToolsPanel: React.FC<ToolsPanelProps> = ({ togglePanel }) => {
  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      {/* Header */}
      <div className="flex justify-between items-center p-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold">Tools Library</h2>
        <button
          onClick={() => togglePanel(null)}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
        >
          <FiX />
        </button>
      </div>

      {/* Sections */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Geospatial Tools Section */}
        <div>
          <h3 className="text-md font-semibold mb-2">Geo-Engineering Tools</h3>
          <div className="border border-gray-200 rounded-lg h-24 flex items-center justify-center text-gray-400">
            No tools yet
          </div>
        </div>

        {/* Workflows Section */}
        <div>
          <h3 className="text-md font-semibold mb-2">Workflow Tools</h3>
          <div className="space-y-2">
            {workflows.map((workflow, i) => {
              return (
                <button
                  key={i}
                  className="w-full text-left p-2 border border-gray-200 rounded-lg hover:bg-gray-50"
                >
                  {workflow}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ToolsPanel;
