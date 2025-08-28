import {
    Dropdown,
    DropdownItem,
    DropdownMenu,
    DropdownTrigger,
} from "@heroui/react";
import { useEffect, useRef } from "react";
import { FaCheck, FaEllipsisH, FaPen, FaTimes, FaTrash } from "react-icons/fa";
import type { SessionInfo } from "../../../types/SessionInfo";

interface Props {
    session: SessionInfo;
    editingId: string | null;
    newName: string;
    setNewName: (val: string) => void;
    handleSessionClick: (id: string) => void;
    handleEditClick: (session: SessionInfo) => void;
    handleCancelEdit: (
        e?: React.MouseEvent<HTMLButtonElement, MouseEvent>
    ) => void;
    handleSaveEdit: (id: string) => void;
    handleDeleteSession: (id: string) => void;
}

const SessionCard = ({
    session,
    editingId,
    newName,
    setNewName,
    handleSessionClick,
    handleEditClick,
    handleCancelEdit,
    handleSaveEdit,
    handleDeleteSession,
}: Props) => {
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (editingId === session.session_id) {
            inputRef.current?.focus();
        }
    }, [editingId, session.session_id]);

    const isEditing = editingId === session.session_id;

    return (
        <div
            key={session.session_id}
            onClick={() => !isEditing && handleSessionClick(session.session_id)}
            className={`group cursor-pointer bg-white px-4 py-2 rounded-md border border-gray-200 text-sm w-full flex justify-between items-center hover:bg-gray-100 transition`}
        >
            {isEditing ? (
                <div className="flex items-center w-full gap-2">
                    <input
                        ref={inputRef}
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                handleSaveEdit(session.session_id);
                            } else if (e.key === "Escape") {
                                handleCancelEdit();
                            }
                        }}
                        className="flex-1 rounded-md border px-2 py-1 outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            handleSaveEdit(session.session_id);
                        }}
                        className="p-1 rounded-full bg-green-100 text-green-700 hover:bg-green-200"
                        title="Save"
                    >
                        <FaCheck />
                    </button>
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            handleCancelEdit(e);
                        }}
                        className="p-1 rounded-full bg-red-100 text-red-600 hover:bg-red-200"
                        title="Cancel"
                    >
                        <FaTimes />
                    </button>
                </div>
            ) : (
                <>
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
                                    onClick={() => handleEditClick(session)}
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
                </>
            )}
        </div>
    );
};

export default SessionCard;
