import api from "@/axios/Axios";
import { queryKeys } from "@/utils/queryKeys";
import { useAuth } from "@/hooks/useAuth";
import { selectLeftbarCollapsed } from "@/redux/slices/sessionSlice";
import type { SessionInfo } from "@/types/session.types";
import { Button, Skeleton, Tooltip } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GoPlus } from "react-icons/go";
import { motion, AnimatePresence } from "framer-motion";
import SessionCard from "./SessionCard";
import { useNavigate } from "react-router-dom";

interface LeftbarBodyProps {
  handleSessionClick: (id: string) => void;
  handleRenameClick: (session: SessionInfo) => void;
  handleDeleteSession: (id: string) => void;
  handleClearChat: (id: string) => void;
  onCreateSession: () => void;
  isCreatingSession: boolean;
}

const LeftbarBody = ({
  handleSessionClick,
  handleRenameClick,
  handleDeleteSession,
  handleClearChat,
  onCreateSession,
  isCreatingSession,
}: LeftbarBodyProps) => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);

  // Fetch sessions
  const { data: sessions = [], isFetching } = useQuery<SessionInfo[]>({
    queryKey: queryKeys.sessions(),
    queryFn: async () => {
      if (!isAuthenticated) return [];
      const res = await api.get<SessionInfo[]>("/session");
      return res.data;
    },
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });

  const newChatButton = (
    <Button
      onPress={() => {
        if (!isAuthenticated) {
          navigate("/signup");
        } else {
          onCreateSession();
        }
      }}
      isLoading={isCreatingSession}
      className={`w-full justify-start border border-gray-100 bg-white hover:bg-gray-50 h-11 rounded-xl transition-all duration-200 ${
        leftbarCollapsed ? "px-0 justify-center" : "px-3 gap-3"
      }`}
      startContent={
        <div className={`flex items-center justify-center p-1.5 rounded-lg bg-gray-50 text-[#2C798C] ${leftbarCollapsed ? "" : ""}`}>
          <GoPlus size={20} />
        </div>
      }
      variant="light"
      isIconOnly={leftbarCollapsed}
    >
      <AnimatePresence>
        {!leftbarCollapsed && (
          <motion.span
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: "auto" }}
            exit={{ opacity: 0, width: 0 }}
            className="text-gray-700 font-semibold text-sm whitespace-nowrap overflow-hidden"
          >
            New Chat
          </motion.span>
        )}
      </AnimatePresence>
    </Button>
  );

  return (
    <div 
      className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin py-2"
      style={{ scrollbarGutter: "stable" }}
    >
      {/* New Chat */}
      <div className="px-3 py-3">
        {leftbarCollapsed ? (
          <Tooltip content="New Chat" placement="right">
            {newChatButton}
          </Tooltip>
        ) : (
          newChatButton
        )}
      </div>

      {/* Session History */}
      <div className="px-3 pb-3">
        <AnimatePresence>
          {!leftbarCollapsed && (
            <motion.p
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="text-[11px] uppercase tracking-wider text-gray-400 font-bold mb-3 px-1"
            >
              History
            </motion.p>
          )}
        </AnimatePresence>
        
        <div className="space-y-1.5">
          {isFetching
            ? [1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className={`rounded-xl h-10 bg-gray-50 w-full ${leftbarCollapsed ? "h-11" : ""}`} />
            ))
            : sessions.length > 0
              ? sessions.map((s) => (
                <SessionCard
                  key={s.session_id}
                  session={s}
                  handleSessionClick={handleSessionClick}
                  handleRenameClick={handleRenameClick}
                  handleDeleteSession={handleDeleteSession}
                  handleClearChat={handleClearChat}
                />
              ))
              : !leftbarCollapsed && (
                <p className="text-sm text-gray-400 px-1 italic">No sessions yet.</p>
              )}
        </div>
      </div>
    </div>
  );
};

export default LeftbarBody;
