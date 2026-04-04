import api from "@/axios/Axios";
import { queryKeys } from "@/utils/queryKeys";
import {
  selectLeftbarCollapsed,
  setActivePanel,
  toggleLeftbarCollapsed,
} from "@/redux/slices/sessionSlice";
import { clearCatalogUiSession } from "@/redux/slices/catalogUiSlice";
import { clearUploadSession } from "@/redux/slices/uploadThunks";
import type { SessionInfo } from "@/types/session.types";
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  addToast,
} from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import LeftbarHeader from "./Header";
import LeftbarBody from "./LeftbarBody";
import UserCard from "./UserCard";
import { useSessionChat, useSessionControls } from "../context/SessionContext";

const Leftbar = () => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState<string>("");
  const leftbarCollapsed = useSelector(selectLeftbarCollapsed);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { id: currentSessionId } = useParams<{ id: string }>();

  const queryClient = useQueryClient();
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<SessionInfo | null>(
    null
  );
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [sessionToClear, setSessionToClear] = useState<string | null>(null);
  const { setMessages } = useSessionChat();
  const { cancelStream } = useSessionControls();

  const handleClearChat = (session_id: string) => {
    setSessionToClear(session_id);
    setClearModalOpen(true);
  };

  const clearChatMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      await api.delete("/agent/messages", {
        params: { session_id: sessionId },
      });
    },
    onSuccess: (_, sessionId) => {
      if (currentSessionId === sessionId) {
        cancelStream();
        setMessages([]);
      }

      // 1. Force the query cache to be empty immediately
      // The backend returns Message[], so we must provide an empty array []
      queryClient.setQueryData(queryKeys.agentMessages(sessionId), []);

      // 2. Invalidate to ensure background sync is consistent
      queryClient.invalidateQueries({ queryKey: queryKeys.agentMessages(sessionId) });
      
      addToast({
        title: "Chat Cleared",
        description: "Message history has been reset for this session.",
        color: "success",
      });
    },
    onError: (error: any) => {
      addToast({
        title: "Clear Failed",
        description: error.response?.data?.detail || "Failed to clear chat",
        color: "danger",
      });
    },
  });

  const confirmClearChat = () => {
    if (sessionToClear) {
      clearChatMutation.mutate(sessionToClear);
      setClearModalOpen(false);
      setSessionToClear(null);
    }
  };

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
      queryClient.setQueryData<SessionInfo[]>(queryKeys.sessions(), (old) =>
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
      queryClient.setQueryData<SessionInfo[]>(queryKeys.sessions(), (old) =>
        old ? old.filter((s) => s.session_id !== deletedId) : []
      );

      // Clear persisted upload/task state
      dispatch(clearUploadSession(deletedId) as any);
      dispatch(clearCatalogUiSession(deletedId));

      localStorage.removeItem(`upload_filenames_${deletedId}`);

      const isActiveSession = currentSessionId === deletedId;

      if (isActiveSession) {
        dispatch(setActivePanel(null));
        navigate("/", { replace: true });
      }

      // Avoid removing queries for the currently mounted session before the route unmounts.
      // Otherwise active observers briefly refetch with a deleted session id and log 404s.
      if (!isActiveSession) {
        queryClient.removeQueries({ queryKey: queryKeys.allFiles(deletedId) });
        queryClient.removeQueries({ queryKey: queryKeys.catalogFiles(deletedId) });
        queryClient.removeQueries({ queryKey: queryKeys.agentMessages(deletedId) });
        queryClient.removeQueries({ queryKey: queryKeys.thematicMaps(deletedId) });
        queryClient.removeQueries({ queryKey: queryKeys.tableRows(deletedId) });
      }
      // Asset cleanup runs async in a background task on the server.
      // However, soft-delete is synchronous, so we refresh immediately.
      queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });

      // Invalidate again after a delay just in case any background residue was cleared.
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.storageUsage() });
      }, 3000);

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

  const handleSessionClick = (id: string) => {
    dispatch(setActivePanel(null));
    navigate(`/session/${id}`);
  };

  const handleDeleteSession = (session_id: string) => {
    setSessionToDelete(session_id);
    setDeleteModalOpen(true);
  };

  const confirmDeleteSession = () => {
    if (sessionToDelete) {
      deleteSession.mutate(sessionToDelete);
      setDeleteModalOpen(false);
      setSessionToDelete(null);
    }
  };

  const cancelDeleteSession = () => {
    setDeleteModalOpen(false);
    setSessionToDelete(null);
  };

  // Mutation: Create session
  const createSession = useMutation({
    mutationFn: async () => {
      const res = await api.post("/session");
      return res.data;
    },
    onSuccess: (newSession) => {
      queryClient.setQueryData<SessionInfo[]>(queryKeys.sessions(), (old) =>
        old ? [newSession, ...old] : [newSession]
      );
      navigate(`/session/${newSession.session_id}`);
    },
  });

  const toggleCollapse = () => {
    dispatch(toggleLeftbarCollapsed());
    if (leftbarCollapsed && editingId) {
      setEditingId(null);
      setNewName("");
    }
  };

  return (
    <motion.aside
      initial={false}
      animate={{ width: leftbarCollapsed ? 72 : 280 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="relative h-full bg-white border-r border-gray-100 flex flex-col overflow-hidden z-20"
    >
      <LeftbarHeader toggleCollapse={toggleCollapse} />

      <motion.div
        className="flex-1 flex flex-col min-h-0 min-w-0"
        animate={{ opacity: 1 }}
      >
        <LeftbarBody
          handleSessionClick={handleSessionClick}
          handleRenameClick={handleRenameClick}
          handleDeleteSession={handleDeleteSession}
          handleClearChat={handleClearChat}
          onCreateSession={() => createSession.mutate()}
          isCreatingSession={createSession.isPending}
        />
      </motion.div>
      
      <UserCard />

      {/* Clear Chat Confirmation Modal */}
      <Modal
        isOpen={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        scrollBehavior="inside"
        size="md"
      >
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Clear Chat History</h3>
          </ModalHeader>
          <ModalBody className="text-sm text-gray-500">
            Are you sure you want to clear the chat history for this session?
            This will reset the agent's memory but{" "}
            <span className="font-bold text-gray-700">
              keep all your uploaded files and maps.
            </span>
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button variant="flat" onPress={() => setClearModalOpen(false)}>
              Cancel
            </Button>
            <Button
              color="warning"
              onPress={confirmClearChat}
              isLoading={clearChatMutation.isPending}
            >
              Clear Messages
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Rename Session Modal */}
      <Modal
        isOpen={renameModalOpen}
        onClose={handleRenameCancel}
        scrollBehavior="inside"
        size="md"
      >
        <ModalContent className="w-full p-3">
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

      {/* Delete Session Confirmation Modal */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={cancelDeleteSession}
        scrollBehavior="inside"
        size="md"
      >
        <ModalContent className="w-full p-3">
          <ModalHeader>
            <h3 className="text-md font-semibold">Confirm Deletion</h3>
          </ModalHeader>
          <ModalBody>
            Are you sure you want to delete this session? This action cannot be
            undone.
          </ModalBody>
          <ModalFooter className="justify-end gap-2">
            <Button onPress={cancelDeleteSession}>Cancel</Button>
            <Button color="danger" onPress={confirmDeleteSession}>
              Delete
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </motion.aside>
  );
};

export default Leftbar;
