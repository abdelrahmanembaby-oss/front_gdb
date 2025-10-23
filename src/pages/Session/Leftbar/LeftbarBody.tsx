import { Button, Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { FaPlus } from "react-icons/fa";
import { Link } from "react-router-dom";
import api from "../../../axios/Axios";
import { useAuth } from "../../../hooks/useAuth";
import type { SessionInfo } from "../../../types/SessionInfo";
import SessionCard from "./SessionCard";

interface LeftbarBodyProps {
  leftbarCollapsed: boolean;
  handleSessionClick: (id: string) => void;
  handleRenameClick: (session: SessionInfo) => void;
  handleDeleteSession: (id: string) => void;
}

const LeftbarBody = ({
  leftbarCollapsed,
  handleSessionClick,
  handleRenameClick,
  handleDeleteSession,
}: LeftbarBodyProps) => {
  const { isAuthenticated, openLogin } = useAuth();

  // Fetch sessions
  const { data: sessions = [], isFetching } = useQuery<SessionInfo[]>({
    queryKey: ["sessions"],
    queryFn: async () => {
      if (!isAuthenticated) return [];
      const res = await api.get<SessionInfo[]>("/session");
      return res.data;
    },
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden">
      {/* New Chat */}
      <div className="px-3 py-3">
        <Button
          as={Link}
          to={"/"}
          onPress={() => !isAuthenticated && openLogin()}
          startContent={<FaPlus className="text-sm text-gray-600" />}
          variant="ghost"
          isIconOnly={leftbarCollapsed}
        >
          {!leftbarCollapsed && "New Chat"}
        </Button>
      </div>

      {/* Session History */}
      {!leftbarCollapsed && (
        <div className="px-3 pb-3">
          <p className="text-sm text-gray-600 font-semibold mb-3">History</p>
          <div className="space-y-2 flex-1">
            {isFetching
              ? [1, 2, 3].map((i) => (
                <Skeleton key={i} className="rounded-lg h-9 bg-default-300" />
              ))
              : sessions.length > 0
                ? sessions.map((s) => (
                  <SessionCard
                    key={s.session_id}
                    session={s}
                    handleSessionClick={handleSessionClick}
                    handleRenameClick={handleRenameClick}
                    handleDeleteSession={handleDeleteSession}
                  />
                ))
                : (
                  <p className="text-sm text-gray-500">No sessions yet.</p>
                )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LeftbarBody;
