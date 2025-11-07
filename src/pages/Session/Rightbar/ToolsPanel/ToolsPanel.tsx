import {
  Input,
} from "@heroui/react";
import { useState } from "react";
import { FiSearch, FiX } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import GeoToolsSection from "./GeoToolsSection";
import WorkflowToolsSection from "./WorkflowToolsSection";

const ToolsPanel = () => {
  const dispatch = useDispatch();

  // Search states
  const [geoToolsSearchQuery, setGeoToolsSearchQuery] = useState("");
  const [workflowToolsSearchQuery, setWorkflowToolsSearchQuery] = useState("");

  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      {/* Header */}
      <div className="flex justify-between items-center py-3 px-4 border-b border-gray-200">
        <h2 className="font-semibold">Tools Library</h2>
        <button
          onClick={() => dispatch(setActivePanel(null))}
          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
        >
          <FiX />
        </button>
      </div>

      {/* Sections */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Geo Tools Section */}
        <div className="flex-1 flex flex-col overflow-hidden border-b border-gray-200">
          <div className="p-4 pb-2 space-y-2">
            <h3 className="text-sm font-semibold text-gray-700">Geo-Engineering Tools</h3>
            <Input
              size="sm"
              placeholder="Search tools..."
              value={geoToolsSearchQuery}
              onValueChange={setGeoToolsSearchQuery}
              startContent={<FiSearch className="text-gray-400" size={16} />}
              classNames={{
                input: "text-sm",
                inputWrapper: "h-8",
              }}
            />
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <GeoToolsSection searchQuery={geoToolsSearchQuery} />
          </div>
        </div>

        {/* Workflow Tools Section */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-4 pb-2 space-y-2">
            <h3 className="text-sm font-semibold text-gray-700">Workflow Tools</h3>
            <Input
              size="sm"
              placeholder="Search tools..."
              value={workflowToolsSearchQuery}
              onValueChange={setWorkflowToolsSearchQuery}
              startContent={<FiSearch className="text-gray-400" size={16} />}
              classNames={{
                input: "text-sm",
                inputWrapper: "h-8",
              }}
            />
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <WorkflowToolsSection searchQuery={workflowToolsSearchQuery} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ToolsPanel;
