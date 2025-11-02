import { Button } from "@heroui/react";
import { TbLayoutSidebar } from "react-icons/tb";
import { Link } from "react-router-dom";
import { selectLeftbarCollapsed } from "@/redux/slices/sessionSlice";
import { useSelector } from "react-redux";

interface LeftbarHeaderProps {
  toggleCollapse: () => void;
}

const LeftbarHeader = ({ toggleCollapse }: LeftbarHeaderProps) => {
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);

  return (
    <div className="sticky top-0 bg-white border-b border-gray-200 px-3 py-3 flex items-center justify-between z-10">
      {!leftbarCollapsed && (
        <Link
          to="/"
          className="cursor-pointer flex items-center p-2 gap-1 rounded-lg hover:bg-gray-100 transition-colors duration-200 w-fit"
        >
          <img src="/logo.png" alt="GriidAI Logo" className="h-7 w-auto" />
          <img
            src="/logo-text.png"
            alt="GriidAi Logo Text"
            className="h-7 object-contain"
          />
        </Link>
      )}
      <Button
        isIconOnly
        variant="light"
        size="sm"
        onPress={toggleCollapse}
        className={`cursor-w-resize min-w-8 h-8 text-gray-600 hover:bg-gray-100 ${leftbarCollapsed ? "mx-auto" : ""
          }`}
      >
        <TbLayoutSidebar className="text-xl" />
      </Button>
    </div>
  );
};

export default LeftbarHeader;
