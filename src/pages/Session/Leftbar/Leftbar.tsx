import {
  addToast,
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Skeleton,
} from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaPlus } from "react-icons/fa";
import { TbLayoutSidebar } from "react-icons/tb";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../../../axios/Axios";
import { useAuth } from "../../../hooks/useAuth";
import type { SessionInfo } from "../../../types/SessionInfo";
import SessionCard from "./SessionCard";
import { useDispatch, useSelector } from "react-redux";
import {
  selectLeftbarCollapsed,
  toggleLeftbarCollapsed,
} from "../../../redux/slices/sessionSlice";

const Leftbar = () => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState<string>("");
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { id: currentSessionId } = useParams<{ id: string }>();
  const { isAuthenticated, openLogin, logout, user } = useAuth();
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

      localStorage.removeItem(`llm_model_${deletedId}`);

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
  const handleLogoutClick = () => setIsLogoutModalOpen(true);
  const confirmLogout = () => {
    logout();
    setIsLogoutModalOpen(false);
  };
  const cancelLogout = () => setIsLogoutModalOpen(false);
  const handleSessionClick = (id: string) => navigate(`/session/${id}`);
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
  const handleSaveEdit = (session_id: string) =>
    renameSession.mutate({ session_id, name: newName });
  const handleDeleteSession = (session_id: string) =>
    deleteSession.mutate(session_id);

  const toggleCollapse = () => {
    dispatch(toggleLeftbarCollapsed());
    if (leftbarCollapsed && editingId) {
      setEditingId(null);
      setNewName("");
    }
  };

  return (
    <>
      <aside
        className={`
        ${leftbarCollapsed ? "w-16" : "w-64"} 
        relative h-screen bg-white border-r border-gray-200 
        transition-all duration-200 ease-in-out flex flex-col
      `}
      >
        {/* Top: Logo & Collapse - STICKY */}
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
            className={`cursor-w-resize min-w-8 h-8 text-gray-600 hover:bg-gray-100 ${
              leftbarCollapsed ? "mx-auto" : ""
            }`}
          >
            <TbLayoutSidebar className="text-xl" />
          </Button>
        </div>

        {/* Scrollable Middle Section */}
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
              <p className="text-sm text-gray-600 font-semibold mb-3">
                History
              </p>
              <div className="space-y-2 flex-1">
                {isFetching ? (
                  [1, 2, 3].map((i) => (
                    <Skeleton
                      key={i}
                      className="rounded-lg h-9 bg-default-300"
                    />
                  ))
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
            </div>
          )}
        </div>

        {/* Bottom: User Card - STICKY */}
        {!leftbarCollapsed && (
          <div className="sticky bottom-0 border-t border-gray-200 bg-white z-10">
            <div className="p-3 flex items-center justify-between text-center">
              {!isAuthenticated ? (
                <Button
                  variant="flat"
                  color="success"
                  onPress={openLogin}
                  size="sm"
                  className="w-full"
                >
                  Login / Signup
                </Button>
              ) : (
                <>
                  <p className="text-sm text-gray-700 truncate">
                    {`${user?.first_name ?? ""} ${user?.last_name ?? ""}`}
                  </p>
                  <Button
                    variant="flat"
                    color="danger"
                    onPress={handleLogoutClick}
                    size="sm"
                    className="mt-2"
                  >
                    Logout
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Logout Confirmation Modal */}
        <Modal
          isOpen={isLogoutModalOpen}
          onClose={cancelLogout}
          scrollBehavior="inside"
        >
          <ModalContent className="max-w-sm w-full p-3">
            <ModalHeader>
              <h3 className="text-md font-semibold">Confirm Logout</h3>
            </ModalHeader>
            <ModalBody>
              Are you sure you want to logout? You will need to login again to
              continue.
            </ModalBody>
            <ModalFooter className="justify-end gap-2">
              <Button onPress={cancelLogout}>Cancel</Button>
              <Button color="danger" onPress={confirmLogout}>
                Logout
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </aside>
    </>
  );
};

export default Leftbar;
