import { addToast, Button, Divider, Skeleton } from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaBars, FaChevronLeft, FaPlus } from "react-icons/fa";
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
    // If expanding and editing, cancel edit
    if (isCollapsed && editingId) {
      setEditingId(null);
      setNewName("");
    }
  };

  return (
    <div
      className={`
        ${isCollapsed ? "w-16" : "w-64"} 
        h-screen overflow-y-auto overflow-x-hidden bg-white border-r border-gray-200 
        transition-all duration-200 ease-in-out
        ${isCollapsed ? "px-3" : "px-5"} py-3
        flex flex-col
      `}
    >
      {/* Header Section */}
      <div className="flex items-center justify-between mb-5">
        {!isCollapsed && (
          <Link
            to="/"
            className="cursor-pointer flex items-center p-2 rounded-lg hover:bg-gray-100 transition-colors duration-200 w-fit"
          >
            <img
              src="/logo.png"
              alt="GriidAI Logo"
              className="h-8 w-8 object-contain"
            />
          </Link>
        )}

        <Button
          isIconOnly
          variant="light"
          size="sm"
          onPress={toggleCollapse}
          className={`
            min-w-8 h-8 text-gray-600 hover:bg-gray-100
            ${isCollapsed ? "mx-auto" : ""}
          `}
        >
          {isCollapsed ? (
            <FaBars className="text-sm" />
          ) : (
            <FaChevronLeft className="text-sm" />
          )}
        </Button>
      </div>

      {/* New Chat Button */}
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

      {/* Expanded Content */}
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
              // Show actual sessions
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
              // Show "No sessions" when fetching is done and sessions list is empty
              <p className="text-sm text-gray-500">No sessions yet.</p>
            )}
          </div>

          <Divider className="my-5" />
          <p className="text-sm text-gray-600 font-semibold mb-3">
            🔧 Research Tools
          </p>
          <div className="space-y-2">
            <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words hover:bg-gray-50 transition-colors cursor-pointer">
              📄 Extractor
            </div>
            <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words hover:bg-gray-50 transition-colors cursor-pointer">
              📘 Reader
            </div>
            <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words hover:bg-gray-50 transition-colors cursor-pointer">
              🖼️ Map Chat
            </div>
            <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full flex items-center justify-between hover:bg-gray-50 transition-colors cursor-pointer">
              <span className="break-words">🌐 Map Generator</span>
              <span className="text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">
                BETA
              </span>
            </div>
            <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words hover:bg-gray-50 transition-colors cursor-pointer">
              🧪 More Beta Tools
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Leftbar;
