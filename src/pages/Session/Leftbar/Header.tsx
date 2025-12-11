import { selectLeftbarCollapsed, setActivePanel } from "@/redux/slices/sessionSlice";
import { Button } from "@heroui/react";
import { BsGrid } from "react-icons/bs";
import { TbLayoutSidebar } from "react-icons/tb";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";

interface LeftbarHeaderProps {
  toggleCollapse: () => void;
}

const LeftbarHeader = ({ toggleCollapse }: LeftbarHeaderProps) => {
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);
  const dispatch = useDispatch();

  return (
    <div className="sticky top-0 bg-white border-b border-gray-200 px-3 py-3 flex items-center justify-between z-10">
      {!leftbarCollapsed && (
        <Link
          to="/"
          onClick={() => dispatch(setActivePanel(null))}
          className="text-[#2C798C] cursor-pointer flex items-center p-2 gap-2 rounded-lg hover:bg-gray-100 transition-colors duration-200 w-fit"
        >
          <img src="/logo.png" alt="GriidAI Logo" className="h-8 w-auto" />
          <span className="font-raleway text-2xl font-bold">
            GriidAi
            <sup className="italic text-sm ">TM</sup>
          </span>

        </Link>
      )}
      <Button
        isIconOnly
        variant="light"
        size="sm"
        onPress={toggleCollapse}
        className={`cursor-w-resize min-w-8 h-8 text-gray-800 hover:bg-gray-100 ${leftbarCollapsed ? "mx-auto" : ""
          }`}
      >
        <BsGrid className="text-base" />
      </Button>
    </div>
  );
};

export default LeftbarHeader;
