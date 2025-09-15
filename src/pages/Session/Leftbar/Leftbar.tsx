import { addToast, Button, Skeleton } from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaPlus } from "react-icons/fa";
import { TbLayoutSidebar } from "react-icons/tb";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../../../axios/Axios";
import { useAuth } from "../../../hooks/useAuth";
import type { SessionInfo } from "../../../types/SessionInfo";
import SessionCard from "./SessionCard";
const Leftbar = () => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState<string>("");
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const navigate = useNavigate();
  const { id: currentSessionId } = useParams<{ id: string }>();
  const { isAuthenticated, openLogin } = useAuth();
  const queryClient = useQueryClient();

  // Fetch sessions
  const { data: sessions = [], isFetching } = useQuery<SessionInfo[]>({
    queryKey: ["sessions"],
    queryFn: async () => {
      if (!isAuthenticated) return [];
      const res = await api.get<SessionInfo[]>("/session");
      return res.data;
    },
    enabled: isAuthenticated,
  });

  // Mutation: rename session
  const renameSession = useMutation({
    mutationFn: async ({
      session_id,
      name,
    }: {
      session_id: string;
      name: string;
    }) => {
      const formData = new FormData();
      formData.append("name", name);
      const res = await api.patch(`/session/${session_id}/name`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return res.data;
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData<SessionInfo[]>(["sessions"], (old) =>
        old
          ? old.map((s) =>
              s.session_id === variables.session_id
                ? { ...s, name: data.name }
                : s
            )
          : []
      );
      addToast({
        title: "Session Edited",
        description: "Session edited successfully",
        color: "success",
      });
      setEditingId(null);
      setNewName("");
    },
  });

  // Mutation: delete session
  const deleteSession = useMutation({
    mutationFn: async (session_id: string) => {
      await api.delete(`/session/${session_id}`);
      return session_id;
    },
    onSuccess: (deletedId) => {
      queryClient.setQueryData<SessionInfo[]>(["sessions"], (old) =>
        old ? old.filter((s) => s.session_id !== deletedId) : []
      );
      if (currentSessionId === deletedId) {
        navigate("/", { replace: true });
      }
      addToast({
        title: "Session Deleted",
        description: "Session deleted successfully",
        color: "success",
      });
    },
  });

  const handleSessionClick = (id: string) => {
    navigate(`/session/${id}`);
  };

  const handleEditClick = (session: SessionInfo) => {
    setEditingId(session.session_id);
    setNewName(session.name);
  };

  const handleCancelEdit = (
    e: React.MouseEvent<HTMLButtonElement, MouseEvent>
  ) => {
    e.stopPropagation();
    setEditingId(null);
    setNewName("");
  };

  const handleSaveEdit = (session_id: string) => {
    renameSession.mutate({ session_id, name: newName });
  };

  const handleDeleteSession = (session_id: string) => {
    deleteSession.mutate(session_id);
  };

  const toggleCollapse = () => {
    setIsCollapsed(!isCollapsed);
    if (isCollapsed && editingId) {
      setEditingId(null);
      setNewName("");
    }
  };

  return (
    <aside
      className={`
        ${isCollapsed ? "w-16" : "w-64"} 
        h-screen overflow-y-auto overflow-x-hidden bg-white border-r border-gray-200 
        transition-all duration-200 ease-in-out
        ${isCollapsed ? "px-3" : "px-5"} py-3
        flex flex-col
      `}
    >
      <div className="flex items-center justify-between mb-5">
        {!isCollapsed && (
          <Link
            to="/"
            className="cursor-pointer flex items-center p-2 rounded-lg hover:bg-gray-100 transition-colors duration-200 w-fit"
          >
            <img
              src="/logo.png"
              alt="GriidAI Logo"
              className="h-7 w-auto object-contain"
            />
          </Link>
        )}

        <Button
          isIconOnly
          variant="light"
          size="sm"
          onPress={toggleCollapse}
          className={`
            cursor-w-resize min-w-8 h-8 text-gray-600 hover:bg-gray-100
            ${isCollapsed ? "mx-auto" : ""}
          `}
        >
          {isCollapsed ? (
            <TbLayoutSidebar className="text-xl" />
          ) : (
            <TbLayoutSidebar className="text-xl" />
          )}
        </Button>
      </div>

      <div className="mb-5">
        <Button
          as={Link}
          to={"/"}
          onPress={() => {
            if (!isAuthenticated) openLogin();
          }}
          startContent={<FaPlus className="text-sm text-gray-600" />}
          variant="ghost"
          isIconOnly={isCollapsed}
        >
          {!isCollapsed && "New Chat"}
        </Button>
      </div>

      {!isCollapsed && (
        <>
          <p className="text-sm text-gray-600 font-semibold mb-3">History</p>
          <div className="space-y-2">
            {isFetching ? (
              <>
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="rounded-lg h-9 bg-default-300" />
                ))}
              </>
            ) : sessions.length > 0 ? (
              sessions.map((s) => (
                <SessionCard
                  key={s.session_id}
                  session={s}
                  editingId={editingId}
                  newName={newName}
                  setNewName={setNewName}
                  handleSessionClick={handleSessionClick}
                  handleEditClick={handleEditClick}
                  handleCancelEdit={handleCancelEdit}
                  handleSaveEdit={handleSaveEdit}
                  handleDeleteSession={handleDeleteSession}
                />
              ))
            ) : (
              <p className="text-sm text-gray-500">No sessions yet.</p>
            )}
          </div>
        </>
      )}
    </aside>
  );
};

export default Leftbar;
