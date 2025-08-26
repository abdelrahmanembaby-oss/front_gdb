import {
  addToast,
  Button,
  Divider,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import { useEffect, useState } from "react";
import {
  FaCheck,
  FaEllipsisH,
  FaPen,
  FaPlus,
  FaTimes,
  FaTrash,
} from "react-icons/fa";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../../axios/Axios";
import { useAuth } from "../../context/AuthContext";
import type { SessionInfo } from "../../types/SessionInfo";

const Leftbar = () => {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState<string>("");
  const navigate = useNavigate();
  const { id: currentSessionId } = useParams<{ id: string }>();
  const { isAuthenticated, openLogin } = useAuth();

  useEffect(() => {
    const fetchSessions = async () => {
      try {
        if (!isAuthenticated) {
          setSessions([]);
          return;
        }
        const res = await api.get<SessionInfo[]>("/session");
        setSessions(res.data);
      } catch (err) {
        console.error("Failed to fetch sessions:", err);
      }
    };
    fetchSessions();
  }, [currentSessionId, isAuthenticated]);

  const handleSessionClick = (id: string) => {
    navigate(`/session/${id}`);
  };

  const handleNewChat = async () => {
    if (!isAuthenticated) {
      openLogin();
      return;
    }
    try {
      const res = await api.post("/session");
      const newSessionId = res.data.session_id;
      navigate(`/session/${newSessionId}`);
    } catch (err) {
      console.error("Failed to create new session:", err);
    }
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

  const handleSaveEdit = async (session_id: string) => {
    try {
      const formData = new FormData();
      formData.append("name", newName);
      const res = await api.patch(`/session/${session_id}/name`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setSessions((prev) =>
        prev.map((s) =>
          s.session_id === session_id ? { ...s, name: res.data.name } : s
        )
      );
      addToast({
        title: "Session Edited",
        description: "Session edited successfully",
        color: "success",
      });
      setEditingId(null);
      setNewName("");
    } catch (err) {
      console.error("Failed to update session name:", err);
    }
  };

  const handleDeleteSession = async (session_id: string) => {
    try {
      await api.delete(`/session/${session_id}`);
      setSessions((prev) => prev.filter((s) => s.session_id !== session_id));
      if (currentSessionId === session_id) {
        navigate("/", { replace: true });
      }
      addToast({
        title: "Session Deleted",
        description: "Session deleted successfully",
        color: "success",
      });
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  };

  return (
    <div className="w-64 h-screen overflow-y-auto bg-white px-5 py-3 border-r border-gray-200 space-y-5">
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

      <Button
        onPress={handleNewChat}
        startContent={<FaPlus className="text-sm text-gray-600" />}
        variant="ghost"
      >
        New Chat{" "}
      </Button>

      {/* <Button
        as={Link}
        to={"/"}
        startContent={<FaPlus className="text-sm text-gray-600" />}
        variant="ghost"
      >
        New Chat{" "}
      </Button> */}

      <p className="text-sm text-gray-600 font-semibold">History</p>
      <div className="space-y-2">
        {sessions.length > 0 ? (
          sessions.map((s) => (
            <div
              key={s.session_id}
              onClick={() => handleSessionClick(s.session_id)}
              className="group cursor-pointer bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words flex justify-between items-center hover:bg-gray-100"
            >
              {editingId === s.session_id ? (
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="outline-none flex-1 px-2 py-1 border rounded"
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSaveEdit(s.session_id);
                    }}
                    className="text-green-600 hover:text-green-800"
                    title="Save"
                  >
                    <FaCheck />
                  </button>
                  <button
                    onClick={handleCancelEdit}
                    className="text-red-600 hover:text-red-800"
                    title="Cancel"
                  >
                    <FaTimes />
                  </button>
                </div>
              ) : (
                <div className="flex-1 whitespace-nowrap overflow-hidden text-ellipsis">
                  {s.name}
                </div>
              )}

              {editingId !== s.session_id && (
                <div
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Dropdown>
                    <DropdownTrigger>
                      <button className="cursor-pointer  p-1 text-gray-500 hover:text-gray-800">
                        <FaEllipsisH />
                      </button>
                    </DropdownTrigger>
                    <DropdownMenu aria-label="Session actions">
                      <DropdownItem
                        key="rename"
                        startContent={<FaPen className="text-gray-600" />}
                        onClick={() => handleEditClick(s)}
                      >
                        Rename
                      </DropdownItem>
                      <DropdownItem
                        key="delete"
                        className="text-danger"
                        startContent={<FaTrash className="text-red-600" />}
                        onClick={() => handleDeleteSession(s.session_id)}
                      >
                        Delete
                      </DropdownItem>
                    </DropdownMenu>
                  </Dropdown>
                </div>
              )}
            </div>
          ))
        ) : (
          <p className="text-gray-400 text-sm">No sessions yet</p>
        )}
      </div>
      <Divider className="my-5" />
      <p className="text-sm text-gray-600 font-semibold">🔧 Research Tools</p>
      <div className="space-y-2">
        <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words">
          📄 Extractor
        </div>
        <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words">
          📘 Reader
        </div>
        <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words">
          🖼️ Map Chat
        </div>
        <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full flex items-center justify-between">
          <span className="break-words">🌐 Map Generator</span>
          <span className="text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">
            BETA
          </span>
        </div>
        <div className="bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full break-words">
          🧪 More Beta Tools
        </div>
      </div>
    </div>
  );
};

export default Leftbar;
