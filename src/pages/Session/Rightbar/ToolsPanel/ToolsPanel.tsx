import { FiX } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { setActivePanel } from "../../../../redux/slices/sessionSlice";
import GeoToolsSection from "./GeoToolsSection";
import WorkflowToolsSection from "./WorkflowToolsSection";

const ToolsPanel = () => {
  const dispatch = useDispatch();
  return (
    <div className="w-72 h-full bg-white border-l border-gray-200 shadow-md flex flex-col transition-all duration-300">
      {/* Header */}
      <div className="flex justify-between items-center p-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold">Tools Library</h2>
        <button
          onClick={() => dispatch(setActivePanel(null))}

          className="cursor-pointer text-gray-500 text-xl hover:text-gray-700"
        >
          <FiX />
        </button>
      </div>

      {/* Sections */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <GeoToolsSection />
        <WorkflowToolsSection />
      </div>
    </div>
  );
};

export default ToolsPanel;
