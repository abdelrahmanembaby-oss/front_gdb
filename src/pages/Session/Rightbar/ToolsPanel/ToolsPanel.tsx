import {
  Input,
} from "@heroui/react";
import { useState } from "react";
import { FiSearch, FiX, FiTool } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import GeoToolsSection from "./GeoToolsSection";
import WorkflowToolsSection from "./WorkflowToolsSection";

const ToolsPanel = () => {
  const dispatch = useDispatch();

  // Search state (shared for both sections)
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <div className="w-80 h-full bg-white border-l border-gray-200 shadow-sm flex flex-col transition-all duration-300 font-sans">
      {/* Header */}
      <div className="flex justify-between items-center py-4 px-5 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2">
          <FiTool className="text-gray-600" size={18} />
          <h2 className="font-semibold text-gray-800 text-base">Tools Library</h2>
        </div>
        <button
          onClick={() => dispatch(setActivePanel(null))}
          className="cursor-pointer p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition"
        >
          <FiX size={18} />
        </button>
      </div>

      {/* Top-level Search Bar */}
      <div className="px-5 pb-2">
        <Input
          size="sm"
          placeholder="Search tools..."
          value={searchQuery}
          onValueChange={setSearchQuery}
          startContent={<FiSearch className="text-gray-400 ml-1" size={16} />}
          classNames={{
            input: "text-sm text-gray-700",
            inputWrapper: "h-10 bg-gray-50 border-1 border-gray-100 hover:bg-gray-100 focus-within:bg-white rounded-xl shadow-sm transition-all",
            innerWrapper: "gap-3",
          }}
        />
      </div>

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Geo Tools Section - 50% height */}
        <div className="flex-1 flex flex-col overflow-hidden border-b border-gray-200">
          <div className="px-5 pt-2">
            <h3 className="text-sm font-semibold text-[#2C798C] mb-3">Geo-Engineering Tools</h3>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-4">
            <GeoToolsSection searchQuery={searchQuery} />
          </div>
        </div>

        {/* Workflow Tools Section - 50% height */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-5 pt-2">
            <h3 className="text-sm font-semibold text-[#2C798C] mb-3">Workflow Tools</h3>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-4">
            <WorkflowToolsSection searchQuery={searchQuery} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ToolsPanel;
