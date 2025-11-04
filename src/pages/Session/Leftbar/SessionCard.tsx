import type { SessionInfo } from "@/types/session.types";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import { FaEllipsisH, FaPen, FaTrash } from "react-icons/fa";
import { useParams } from "react-router-dom";

interface Props {
  session: SessionInfo;
  handleSessionClick: (id: string) => void;
  handleRenameClick: (session: SessionInfo) => void;
  handleDeleteSession: (id: string) => void;
}

const SessionCard = ({
  session,
  handleSessionClick,
  handleRenameClick,
  handleDeleteSession,
}: Props) => {
  const { id: currentSessionId } = useParams<{ id: string }>();
  const isActive = session.session_id === currentSessionId;

  return (
    <div
      key={session.session_id}
      onClick={() => handleSessionClick(session.session_id)}
      className={`group cursor-pointer px-4 py-2 rounded-md border text-sm w-full flex justify-between items-center transition
        ${isActive
          ? "bg-gray-100 border-gray-300 text-gray-900"
          : "bg-white border-gray-200 hover:bg-gray-50"
        }
      `}
    >
      <div className="flex-1 truncate">{session.name}</div>
      <div
        className="opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={(e) => e.stopPropagation()}
      >
        <Dropdown>
          <DropdownTrigger>
            <button className="cursor-pointer p-1 text-gray-500 hover:text-gray-800">
              <FaEllipsisH />
            </button>
          </DropdownTrigger>
          <DropdownMenu aria-label="Session actions">
            <DropdownItem
              key="rename"
              startContent={<FaPen className="text-gray-600" />}
              onClick={() => handleRenameClick(session)}
            >
              Rename
            </DropdownItem>
            <DropdownItem
              key="delete"
              className="text-danger"
              startContent={<FaTrash className="text-red-600" />}
              onClick={() => handleDeleteSession(session.session_id)}
            >
              Delete
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </div>
    </div>
  );
};

export default SessionCard;
