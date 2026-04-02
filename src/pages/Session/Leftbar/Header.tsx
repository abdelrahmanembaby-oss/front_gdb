import { selectLeftbarCollapsed, setActivePanel } from "@/redux/slices/sessionSlice";
import { Button } from "@heroui/react";
import { TbLayoutSidebar } from "react-icons/tb";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

interface LeftbarHeaderProps {
  toggleCollapse: () => void;
}

const LeftbarHeader = ({ toggleCollapse }: LeftbarHeaderProps) => {
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);
  const dispatch = useDispatch();

  return (
    <div className="sticky top-0 bg-white border-b border-gray-100 px-4 py-4 flex items-center justify-between z-10 min-h-[73px]">
      <AnimatePresence mode="wait">
        {!leftbarCollapsed && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
          >
            <Link
              to="/"
              onClick={() => dispatch(setActivePanel(null))}
              className="text-[#2C798C] cursor-pointer flex items-center gap-2 rounded-lg transition-colors duration-200 w-fit"
            >
              <img src="/logo.png" alt="GriidAi Logo" className="h-7 w-auto" />
              <span className="font-raleway text-xl font-bold whitespace-nowrap">
                GriidAi
                <sup className="italic text-[10px] ml-0.5">TM</sup>
              </span>
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
      
      <Button
        isIconOnly
        variant="light"
        size="sm"
        onPress={toggleCollapse}
        className={`min-w-9 h-9 text-gray-400 hover:text-[#2C798C] hover:bg-[#2C798C]/5 transition-all ${leftbarCollapsed ? "mx-auto" : ""
          }`}
      >
        <TbLayoutSidebar className={`text-xl transition-transform duration-300 ${leftbarCollapsed ? "rotate-180" : ""}`} />
      </Button>
    </div>
  );
};

export default LeftbarHeader;
