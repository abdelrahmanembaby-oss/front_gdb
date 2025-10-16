import {
  addToast,
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../../axios/Axios";
import { useAuth } from "../../../hooks/useAuth";
import {
  selectLeftbarCollapsed,
  toggleLeftbarCollapsed,
} from "../../../redux/slices/sessionSlice";
import type { SessionInfo } from "../../../types/SessionInfo";
import LeftbarHeader from "./Header";
import LeftbarBody from "./LeftbarBody";
import UserCard from "./UserCard";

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
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<SessionInfo | null>(
    null
  );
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

  const handleRenameClick = (session: SessionInfo) => {
    setSelectedSession(session);
    setNewName(session.name);
    setRenameModalOpen(true);
  };

  const handleRenameConfirm = () => {
    if (selectedSession && newName.trim()) {
      renameSession.mutate({
        session_id: selectedSession.session_id,
        name: newName,
      });
      setRenameModalOpen(false);
    }
  };

  const handleRenameCancel = () => {
    setRenameModalOpen(false);
    setSelectedSession(null);
    setNewName("");
  };

  const handleLogoutClick = () => setIsLogoutModalOpen(true);
  const confirmLogout = () => {
    logout();
    setIsLogoutModalOpen(false);
  };
  const cancelLogout = () => setIsLogoutModalOpen(false);
  const handleSessionClick = (id: string) => navigate(`/session/${id}`);

  const handleDeleteSession = (session_id: string) =>
    deleteSession.mutate(session_id);

  const toggleCollapse = () => {
    dispatch(toggleLeftbarCollapsed());
    if (leftbarCollapsed && editingId) {
      setEditingId(null);
      setNewName("");
    }
  };
console.log("yo mam")
  return (
    <aside
      className={`
        ${leftbarCollapsed ? "w-16" : "w-64"} 
        relative h-screen bg-white border-r border-gray-200 
        transition-all duration-200 ease-in-out flex flex-col
      `}
    >
      <LeftbarHeader
        leftbarCollapsed={leftbarCollapsed}
        toggleCollapse={toggleCollapse}
      />

      {!leftbarCollapsed && (
        <LeftbarBody
          leftbarCollapsed={leftbarCollapsed}
          handleSessionClick={handleSessionClick}
          handleRenameClick={handleRenameClick}
          handleDeleteSession={handleDeleteSession}
        />
      )}

      {/* Bottom: User Card - STICKY */}
      {!leftbarCollapsed && <UserCard onLogoutClick={handleLogoutClick} />}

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

      {/* Rename Session Modal */}
      <Modal
        isOpen={renameModalOpen}
        onClose={handleRenameCancel}
        scrollBehavior="inside"
      >
        <ModalContent className="max-w-sm w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Rename Session</h3>
          </ModalHeader>
          <ModalBody>
            <Input
              autoFocus
              value={newName}
              size="lg"
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Enter new session name"
            />
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button variant="flat" onPress={handleRenameCancel}>
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={handleRenameConfirm}
              isDisabled={!newName.trim()}
            >
              Save
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </aside>
  );
};

export default Leftbar;
