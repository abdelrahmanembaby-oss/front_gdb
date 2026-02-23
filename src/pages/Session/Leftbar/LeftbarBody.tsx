import api from "@/axios/Axios";
import { useAuth } from "@/hooks/useAuth";
import { selectLeftbarCollapsed } from "@/redux/slices/sessionSlice";
import type { SessionInfo } from "@/types/session.types";
import { Button, Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { GoPlus } from "react-icons/go";
import SessionCard from "./SessionCard";

interface LeftbarBodyProps {
  handleSessionClick: (id: string) => void;
  handleRenameClick: (session: SessionInfo) => void;
  handleDeleteSession: (id: string) => void;
  onCreateSession: () => void;
  isCreatingSession: boolean;
}

const LeftbarBody = ({
  handleSessionClick,
  handleRenameClick,
  handleDeleteSession,
  onCreateSession,
  isCreatingSession,
}: LeftbarBodyProps) => {
  const { isAuthenticated, openLogin } = useAuth();
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);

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
          onPress={() => {
            if (!isAuthenticated) {
              openLogin();
            } else {
              onCreateSession();
            }
          }}
          isLoading={isCreatingSession}
          className={`w-full justify-start border-1 border-gray-200 bg-white hover:bg-gray-50 h-10 rounded-xl px-2 gap-3 transition-colors ${leftbarCollapsed ? "justify-center px-0" : ""
            }`}
          startContent={
            <div className="ml-4 flex items-center justify-center p-1.5 rounded-lg bg-gray-100 text-gray-600">
              <GoPlus size={18} />
            </div>
          }
          variant="light"
          isIconOnly={leftbarCollapsed}
        >
          {!leftbarCollapsed && (
            <span className="text-gray-700 font-medium text-sm">
              New Chat
            </span>
          )}
        </Button>
      </div>

      {/* Session History */}
      {!leftbarCollapsed && (
        <div className="px-3 pb-3">
          <p className="text-sm text-gray-500 font-semibold mb-3">History</p>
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
