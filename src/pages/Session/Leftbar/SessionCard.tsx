import { selectLeftbarCollapsed } from "@/redux/slices/sessionSlice";
import type { SessionInfo } from "@/types/session.types";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Tooltip,
} from "@heroui/react";
import { FaEllipsisH, FaPen, FaTrash, FaEraser } from "react-icons/fa";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  session: SessionInfo;
  handleSessionClick: (id: string) => void;
  handleRenameClick: (session: SessionInfo) => void;
  handleDeleteSession: (id: string) => void;
  handleClearChat: (id: string) => void;
}

const SessionCard = ({
  session,
  handleSessionClick,
  handleRenameClick,
  handleDeleteSession,
  handleClearChat,
}: Props) => {
  const { id: currentSessionId } = useParams<{ id: string }>();
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);
  const isActive = session.session_id === currentSessionId;

  const cardContent = (
    <div
      onClick={() => handleSessionClick(session.session_id)}
      className={`group cursor-pointer py-2.5 rounded-xl text-sm w-full flex items-center transition-all duration-200 relative
        ${isActive
          ? "bg-[#2C798C]/10 text-[#2C798C] shadow-sm"
          : "bg-white text-gray-600 hover:bg-gray-50"
        }
        ${leftbarCollapsed ? "px-0 justify-center" : "px-4"}
      `}
    >
      {/* Active State Accent Bar */}
      {isActive && !leftbarCollapsed && (
        <motion.div 
          layoutId="active-bar"
          className="absolute left-1 w-1 h-5 bg-[#2C798C] rounded-full" 
        />
      )}

      <AnimatePresence mode="wait">
        {leftbarCollapsed ? (
          <motion.div
            key="collapsed"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`font-bold text-[10px] uppercase tracking-tighter ${isActive ? "text-[#2C798C]" : "text-gray-400"}`}
          >
            {session.name.substring(0, 2)}
          </motion.div>
        ) : (
          <motion.div 
            key="expanded"
            initial={{ opacity: 0, x: -5 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -5 }}
            className="flex-1 flex justify-between items-center min-w-0"
          >
            <span className="truncate font-medium pr-2">{session.name}</span>
            <div
              className={`flex-shrink-0 transition-opacity ${isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
              onClick={(e) => e.stopPropagation()}
            >
              <Dropdown placement="bottom-end">
                <DropdownTrigger>
                  <button className="cursor-pointer p-1 text-gray-400 hover:text-gray-600 outline-none">
                    <FaEllipsisH size={14} />
                  </button>
                </DropdownTrigger>
                <DropdownMenu aria-label="Session actions">
                  <DropdownItem
                    key="rename"
                    startContent={<FaPen className="text-gray-400" size={12} />}
                    onClick={() => handleRenameClick(session)}
                  >
                    Rename
                  </DropdownItem>
                  <DropdownItem
                    key="clear"
                    startContent={<FaEraser className="text-gray-400" size={12} />}
                    onClick={() => handleClearChat(session.session_id)}
                  >
                    Clear Chat
                  </DropdownItem>
                  <DropdownItem
                    key="delete"
                    className="text-danger"
                    startContent={<FaTrash className="text-danger/70" size={12} />}
                    onClick={() => handleDeleteSession(session.session_id)}
                  >
                    Delete
                  </DropdownItem>
                </DropdownMenu>
              </Dropdown>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (leftbarCollapsed) {
    return (
      <Tooltip content={session.name} placement="right" delay={0} closeDelay={0}>
        {cardContent}
      </Tooltip>
    );
  }

  return cardContent;
};

export default SessionCard;
