import {
  Card,
  CardBody,
  Pagination,
  Button,
  Chip,
  Input,
  Spinner,
  Select,
  SelectItem,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
  Checkbox,
  CheckboxGroup,
  addToast,
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { 
  FaUserShield, 
  FaSearch, 
  FaUserPlus, 
  FaUserMinus, 
  FaHome, 
  FaArrowLeft,
  FaEdit,
  FaKey,
  FaUserCheck,
  FaUserSlash,
  FaTags,
  FaTrash
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { useAuth } from "../../hooks/useAuth";
import { ConfirmationModal } from "../../components/ConfirmationModal";
import type { DevUser, UserCreateRequest, UserUpdateRequest, UserResetPasswordRequest, UserAuthSession, Role, RoleCreateRequest } from "../../types/api.types";

interface PaginatedUsersResponse {
  items: DevUser[];
  total: number;
  page: number;
  page_size: number;
}

export default function UserManagement() {
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [searchQuery, setSearch] = useState("");
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    userId: string | null;
    role: string | null;
    action: "add" | "remove" | null;
    userName: string | null;
  }>({
    isOpen: false,
    userId: null,
    role: null,
    action: null,
    userName: null,
  });
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    roleId: number | null;
    roleName: string | null;
  }>({
    isOpen: false,
    roleId: null,
    roleName: null,
  });

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const addModal = useDisclosure();
  const editModal = useDisclosure();
  const resetPasswordModal = useDisclosure();
  const sessionModal = useDisclosure();
  const roleModal = useDisclosure();

  const [selectedUser, setSelectedUser] = useState<DevUser | null>(null);
  const [userSessions, setUserSessions] = useState<UserAuthSession[]>([]);
  const [newRoleName, setNewRoleName] = useState("");
  const [newUser, setNewUser] = useState<UserCreateRequest>({
    email: "",
    password: "",
    first_name: "",
    last_name: "",
    roles: [],
  });
  const [editUserData, setEditUserData] = useState<UserUpdateRequest>({
    email: "",
    first_name: "",
    last_name: "",
    is_active: true,
  });
  const [newPassword, setNewPassword] = useState("");

  const { data: roles } = useQuery({
    queryKey: ["roles"],
    queryFn: async () => {
      const res = await api.get<Role[]>("/admin/roles");
      return res.data;
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: async (data: RoleCreateRequest) => {
      await api.post("/admin/roles", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      setNewRoleName("");
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: async (roleId: number) => {
      await api.delete(`/admin/roles/${roleId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setDeleteConfirm({ isOpen: false, roleId: null, roleName: null });
    },
    onError: (error: any) => {
      addToast({
        title: "Error",
        description: error.response?.data?.detail || "Failed to delete role",
        color: "danger",
      });
    }
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["users", page, pageSize, searchQuery],
    queryFn: async () => {
      const res = await api.get<PaginatedUsersResponse>("/admin/users", {
        params: {
          page,
          page_size: pageSize,
          q: searchQuery || undefined,
        },
      });
      return res.data;
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({
      userId,
      role,
      action,
    }: {
      userId: string;
      role: string;
      action: "add" | "remove";
    }) => {
      await api.post("/admin/users/roles", {
        user_id: userId,
        role,
        action,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const createUserMutation = useMutation({
    mutationFn: async (data: UserCreateRequest) => {
      await api.post("/admin/users", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      addModal.onClose();
      setNewUser({ email: "", password: "", first_name: "", last_name: "", roles: [] });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ userId, data }: { userId: string; data: UserUpdateRequest }) => {
      await api.put(`/admin/users/${userId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      editModal.onClose();
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ userId, password }: { userId: string; password: UserResetPasswordRequest }) => {
      await api.post(`/admin/users/${userId}/reset-password`, password);
    },
    onSuccess: () => {
      resetPasswordModal.onClose();
      setNewPassword("");
      addToast({
        title: "Success",
        description: "Password reset successfully",
        color: "success",
      });
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      await api.delete(`/admin/sessions/${sessionId}`);
    },
    onSuccess: (_, sessionId) => {
      setUserSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, is_revoked: true } : s))
      );
    },
  });

  const revokeAllSessionsMutation = useMutation({
    mutationFn: async (userId: string) => {
      await api.delete(`/admin/users/${userId}/sessions`);
    },
    onSuccess: () => {
      setUserSessions((prev) =>
        prev.map((s) => ({ ...s, is_revoked: true }))
      );
    },
  });

  const handleRoleToggle = (
    userId: string,
    role: string,
    currentlyHas: boolean,
    userName: string
  ) => {
    setConfirmModal({
      isOpen: true,
      userId,
      role,
      action: currentlyHas ? "remove" : "add",
      userName,
    });
  };

  const confirmRoleChange = async () => {
    if (!confirmModal.userId || !confirmModal.role || !confirmModal.action) return;

    try {
      await updateRoleMutation.mutateAsync({
        userId: confirmModal.userId,
        role: confirmModal.role,
        action: confirmModal.action,
      });
      setConfirmModal({
        isOpen: false,
        userId: null,
        role: null,
        action: null,
        userName: null,
      });
    } catch (error: any) {
      addToast({
        title: "Error",
        description: error.response?.data?.detail || "Failed to update role",
        color: "danger",
      });
    }
  };

  const closeConfirmModal = () => {
    setConfirmModal({
      isOpen: false,
      userId: null,
      role: null,
      action: null,
      userName: null,
    });
  };

  const handleOpenEdit = (user: DevUser) => {
    setSelectedUser(user);
    setEditUserData({
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name || "",
      is_active: user.is_active,
    });
    editModal.onOpen();
  };

  const handleSaveEdit = async () => {
    if (!selectedUser) return;
    try {
      await updateUserMutation.mutateAsync({
        userId: selectedUser.id,
        data: editUserData,
      });
    } catch (error: any) {
      addToast({
        title: "Error",
        description: error.response?.data?.detail || "Failed to update user",
        color: "danger",
      });
    }
  };

  const handleOpenResetPassword = (user: DevUser) => {
    setSelectedUser(user);
    setNewPassword("");
    resetPasswordModal.onOpen();
  };

  const handleSaveResetPassword = async () => {
    if (!selectedUser) return;
    try {
      await resetPasswordMutation.mutateAsync({
        userId: selectedUser.id,
        password: { password: newPassword },
      });
    } catch (error: any) {
      addToast({
        title: "Error",
        description: error.response?.data?.detail || "Failed to reset password",
        color: "danger",
      });
    }
  };

  const handleCreateUser = async () => {
    try {
      await createUserMutation.mutateAsync(newUser);
    } catch (error: any) {
      addToast({
        title: "Error",
        description: error.response?.data?.detail || "Failed to create user",
        color: "danger",
      });
    }
  };

  const handleOpenSessions = async (user: DevUser) => {
    setSelectedUser(user);
    sessionModal.onOpen();
    try {
      const res = await api.get<UserAuthSession[]>(`/admin/users/${user.id}/sessions`);
      setUserSessions(res.data);
    } catch (error: any) {
      addToast({
        title: "Error",
        description: "Failed to fetch sessions",
        color: "danger",
      });
    }
  };

  const totalPages = data ? Math.ceil(data.total / pageSize) : 1;

  if (isError) {
    return (
      <div className="min-h-screen bg-slate-50 p-8 flex items-center justify-center">
        <Card className="max-w-md border border-red-200">
          <CardBody className="text-center p-8">
            <div className="text-red-600 text-5xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">
              Failed to Load Users
            </h2>
            <p className="text-slate-600">Unable to fetch user list</p>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <Button
                startContent={<FaHome />}
                onPress={() => navigate("/")}
                variant="flat"
              >
                Home
              </Button>
              <Button
                startContent={<FaArrowLeft />}
                onPress={() => navigate("/admindashboard")}
                variant="flat"
                className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
              >
                Back to Dashboard
              </Button>
              <div>
                <h1 className="text-4xl font-bold text-slate-800 mb-2">
                  User Management
                </h1>
                <p className="text-slate-600">
                  Manage user roles and permissions
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                color="secondary"
                variant="flat"
                startContent={<FaTags />}
                onPress={roleModal.onOpen}
                className="shadow-sm"
              >
                Manage Roles
              </Button>
              <Button
                color="primary"
                startContent={<FaUserPlus />}
                onPress={addModal.onOpen}
                className="shadow-md"
              >
                Add User
              </Button>
            </div>
          </div>
        </div>

        {/* Search */}
        <Card className="mb-6 shadow-sm border border-slate-200">
          <CardBody className="p-4">
            <Input
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => setSearch(e.target.value)}
              startContent={<FaSearch className="text-slate-400" />}
              classNames={{
                input: "text-slate-800",
                inputWrapper: "border border-slate-300",
              }}
            />
          </CardBody>
        </Card>

        {/* Users Table */}
        <Card className="shadow-sm border border-slate-200">
          <CardBody className="p-0">
            {isLoading ? (
              <div className="flex justify-center items-center p-12">
                <Spinner size="lg" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-100 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        User
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Email
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Last Active
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Roles
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data?.items.map((user) => {
                      const hasAdmin = user.roles.includes("admin");
                      const hasSuperAdmin = user.roles.includes("super_admin");
                      const isCurrentUser = currentUser?.id === user.id;

                      return (
                        <tr key={user.id} className={`hover:bg-slate-50 ${!user.is_active ? "bg-slate-50 opacity-70" : ""}`}>
                          <td className="px-6 py-4">
                            <div>
                              <div className="font-medium text-slate-900">
                                {user.first_name} {user.last_name || ""}
                                {isCurrentUser && (
                                  <Chip
                                    size="sm"
                                    color="primary"
                                    variant="flat"
                                    className="ml-2"
                                  >
                                    You
                                  </Chip>
                                )}
                              </div>
                              <div className="text-sm text-slate-500">
                                ID: {user.id}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-slate-700">
                            {user.email}
                          </td>
                          <td className="px-6 py-4 text-slate-500 text-sm">
                            {user.last_active_at 
                              ? new Date(user.last_active_at).toLocaleString() 
                              : "Never"}
                          </td>
                          <td className="px-6 py-4">
                            <Chip
                              size="sm"
                              color={user.is_active ? "success" : "danger"}
                              variant="dot"
                            >
                              {user.is_active ? "Active" : "Disabled"}
                            </Chip>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex gap-2 flex-wrap">
                              {user.roles.length === 0 ? (
                                <Chip size="sm" variant="flat">
                                  No Roles
                                </Chip>
                              ) : (
                                user.roles.sort().map((role) => (
                                  <Chip
                                    key={role}
                                    size="sm"
                                    color={
                                      role === "super_admin"
                                        ? "warning"
                                        : role === "admin"
                                        ? "success"
                                        : role === "developer"
                                        ? "secondary"
                                        : "default"
                                    }
                                    variant="flat"
                                  >
                                    {role.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                  </Chip>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex gap-2 min-w-[300px] items-center">
                              {!isCurrentUser && (
                                <>
                                  <Select
                                    size="sm"
                                    placeholder="Roles"
                                    className="max-w-[150px]"
                                    onSelectionChange={(keys) => {
                                      const selected = Array.from(keys)[0] as string;
                                      if (!selected) return;
                                      
                                      const [action, role] = selected.split(":");
                                      handleRoleToggle(
                                        user.id,
                                        role,
                                        action === "remove",
                                        `${user.first_name} ${user.last_name || ""}`
                                      );
                                    }}
                                  >
                                    {(roles || []).map((r) => {
                                      const hasRole = user.roles.includes(r.name);
                                      return (
                                        <SelectItem 
                                          key={`${hasRole ? "remove" : "add"}:${r.name}`}
                                          color={hasRole ? "danger" : 
                                                 r.name === "super_admin" ? "warning" :
                                                 r.name === "admin" ? "success" : 
                                                 r.name === "developer" ? "secondary" : "default"}
                                        >
                                          {hasRole ? "Remove" : "Add"} {r.name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                                        </SelectItem>
                                      );
                                    })}
                                  </Select>

                                  <Button
                                    size="sm"
                                    variant="flat"
                                    isIconOnly
                                    onPress={() => handleOpenEdit(user)}
                                    title="Edit Profile"
                                  >
                                    <FaEdit />
                                  </Button>

                                  <Button
                                    size="sm"
                                    variant="flat"
                                    isIconOnly
                                    onPress={() => handleOpenResetPassword(user)}
                                    title="Reset Password"
                                  >
                                    <FaKey />
                                  </Button>

                                  <Button
                                    size="sm"
                                    variant="flat"
                                    isIconOnly
                                    onPress={() => handleOpenSessions(user)}
                                    title="Manage Sessions"
                                  >
                                    <FaUserShield />
                                  </Button>

                                  <Button
                                    size="sm"
                                    variant="flat"
                                    isIconOnly
                                    color={user.is_active ? "danger" : "success"}
                                    onPress={() => updateUserMutation.mutate({ 
                                      userId: user.id, 
                                      data: { is_active: !user.is_active } 
                                    })}
                                    title={user.is_active ? "Disable User" : "Enable User"}
                                  >
                                    {user.is_active ? <FaUserSlash /> : <FaUserCheck />}
                                  </Button>
                                </>
                              )}
                              {isCurrentUser && (
                                <span className="text-sm text-slate-500 italic">
                                  Cannot modify your own account
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-6 flex justify-center">
            <Card className="shadow-sm border border-slate-200">
              <CardBody className="p-4">
                <Pagination
                  total={totalPages}
                  page={page}
                  showControls
                  classNames={{
                    cursor: "bg-slate-800 text-white font-semibold",
                  }}
                  onChange={(newPage) => setPage(newPage)}
                />
              </CardBody>
            </Card>
          </div>
        )}

        {/* Stats */}
        <Card className="mt-6 shadow-sm border border-slate-200">
          <CardBody className="p-4">
            <div className="text-sm text-slate-600">
              Showing {data?.items.length || 0} of {data?.total || 0} users
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        onClose={closeConfirmModal}
        onConfirm={confirmRoleChange}
        title={`Confirm Role ${confirmModal.action === "add" ? "Assignment" : "Removal"}`}
        message={`Are you sure you want to ${confirmModal.action === "add" ? "add" : "remove"} the ${
          confirmModal.role?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
        } role ${confirmModal.action === "add" ? "to" : "from"}`}
        itemName={confirmModal.userName || undefined}
        confirmLabel={confirmModal.action === "add" ? "Add Role" : "Remove Role"}
        confirmColor={confirmModal.action === "add" ? "success" : "danger"}
        cancelLabel="Cancel"
      />

      {/* Role Deletion Confirmation */}
      <ConfirmationModal
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, roleId: null, roleName: null })}
        onConfirm={() => deleteConfirm.roleId && deleteRoleMutation.mutate(deleteConfirm.roleId)}
        title="Delete System Role"
        message="Are you sure you want to permanently delete this role? This will also remove the role from all users currently assigned to it."
        itemName={deleteConfirm.roleName || ""}
        confirmLabel="Delete Role"
        confirmColor="danger"
        cancelLabel="Cancel"
      />

      {/* Add User Modal */}
      <Modal isOpen={addModal.isOpen} onClose={addModal.onClose}>
        <ModalContent>
          <ModalHeader>Add New User</ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-4">
              <Input
                label="Email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              />
              <Input
                label="First Name"
                value={newUser.first_name}
                onChange={(e) => setNewUser({ ...newUser, first_name: e.target.value })}
              />
              <Input
                label="Last Name"
                value={newUser.last_name || ""}
                onChange={(e) => setNewUser({ ...newUser, last_name: e.target.value })}
              />
              <Input
                label="Initial Password"
                type="password"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              />
              <CheckboxGroup
                label="Select Roles"
                value={newUser.roles}
                onValueChange={(roles) => setNewUser({ ...newUser, roles })}
              >
                {(roles || []).map((role) => (
                  <Checkbox key={role.id} value={role.name}>
                    {role.name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </Checkbox>
                ))}
              </CheckboxGroup>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={addModal.onClose}>Cancel</Button>
            <Button color="primary" onPress={handleCreateUser} isLoading={createUserMutation.isPending}>
              Create User
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit User Modal */}
      <Modal isOpen={editModal.isOpen} onClose={editModal.onClose}>
        <ModalContent>
          <ModalHeader>Edit User Profile</ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-4">
              <Input
                label="Email"
                value={editUserData.email}
                onChange={(e) => setEditUserData({ ...editUserData, email: e.target.value })}
              />
              <Input
                label="First Name"
                value={editUserData.first_name}
                onChange={(e) => setEditUserData({ ...editUserData, first_name: e.target.value })}
              />
              <Input
                label="Last Name"
                value={editUserData.last_name || ""}
                onChange={(e) => setEditUserData({ ...editUserData, last_name: e.target.value })}
              />
              <Checkbox
                isSelected={editUserData.is_active}
                onValueChange={(val) => setEditUserData({ ...editUserData, is_active: val })}
              >
                User Active
              </Checkbox>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={editModal.onClose}>Cancel</Button>
            <Button color="primary" onPress={handleSaveEdit} isLoading={updateUserMutation.isPending}>
              Save Changes
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Reset Password Modal */}
      <Modal isOpen={resetPasswordModal.isOpen} onClose={resetPasswordModal.onClose}>
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span>Reset Password</span>
            <span className="text-sm font-normal text-slate-500">
              For {selectedUser?.first_name} {selectedUser?.last_name} ({selectedUser?.email})
            </span>
          </ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-4">
              {/* Hidden username field to help password managers */}
              <input 
                type="text" 
                name="username" 
                value={selectedUser?.email || ""} 
                readOnly 
                className="hidden" 
                autoComplete="username"
              />
              <Input
                label="New Password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
              />
              <p className="text-xs text-slate-500">
                Minimum 6 characters. The user will be able to login with this password immediately.
              </p>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={resetPasswordModal.onClose}>Cancel</Button>
            <Button color="danger" onPress={handleSaveResetPassword} isLoading={resetPasswordMutation.isPending}>
              Reset Password
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Sessions Modal */}
      <Modal isOpen={sessionModal.isOpen} onClose={sessionModal.onClose} size="3xl">
        <ModalContent>
          <ModalHeader>Active Sessions for {selectedUser?.first_name}</ModalHeader>
          <ModalBody>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2">Device / IP</th>
                    <th className="text-left py-2">Last Active</th>
                    <th className="text-left py-2">Created</th>
                    <th className="text-left py-2">Status</th>
                    <th className="text-right py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {userSessions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-slate-500">No active sessions found</td>
                    </tr>
                  ) : (
                    userSessions.map((session) => (
                      <tr key={session.id} className="border-b hover:bg-slate-50">
                        <td className="py-2">
                          <div className="font-medium truncate max-w-[200px]" title={session.user_agent || "Unknown"}>
                            {session.user_agent || "Unknown Device"}
                          </div>
                          <div className="text-xs text-slate-500">{session.ip_address || "Unknown IP"}</div>
                        </td>
                        <td className="py-2">{session.last_active_at ? new Date(session.last_active_at).toLocaleString() : "Never"}</td>
                        <td className="py-2">{session.created_at ? new Date(session.created_at).toLocaleDateString() : "Unknown"}</td>
                        <td className="py-2">
                          <Chip size="sm" color={session.is_revoked ? "danger" : "success"} variant="flat">
                            {session.is_revoked ? "Revoked" : "Active"}
                          </Chip>
                        </td>
                        <td className="py-2 text-right">
                          {!session.is_revoked && (
                            <Button
                              size="sm"
                              color="danger"
                              variant="light"
                              onPress={() => revokeSessionMutation.mutate(session.id)}
                              isLoading={revokeSessionMutation.isPending && revokeSessionMutation.variables === session.id}
                            >
                              Revoke
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </ModalBody>
          <ModalFooter>
            {userSessions.some(s => !s.is_revoked) && (
              <Button 
                color="danger" 
                variant="flat" 
                onPress={() => selectedUser && revokeAllSessionsMutation.mutate(selectedUser.id)}
                isLoading={revokeAllSessionsMutation.isPending}
              >
                Logout from All Devices
              </Button>
            )}
            <Button variant="flat" onPress={sessionModal.onClose}>Close</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Roles Modal */}
      <Modal isOpen={roleModal.isOpen} onClose={roleModal.onClose}>
        <ModalContent>
          <ModalHeader>Manage System Roles</ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-6">
              <div className="flex gap-2">
                <Input
                  placeholder="New role name (e.g. data_scientist)"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  size="sm"
                />
                <Button 
                  color="primary" 
                  size="sm"
                  onPress={() => {
                    if (newRoleName) {
                      createRoleMutation.mutate({ name: newRoleName });
                    }
                  }}
                  isLoading={createRoleMutation.isPending}
                >
                  Create
                </Button>
              </div>
              
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-slate-700">Existing Roles</h3>
                <div className="flex flex-wrap gap-2">
                  {(roles || []).map((role) => {
                    const isSystemRole = ["super_admin", "admin", "developer", "user"].includes(role.name.toLowerCase());
                    return (
                      <Chip 
                        key={role.id} 
                        variant="flat"
                        color={
                          role.name === "super_admin" ? "warning" :
                          role.name === "admin" ? "success" : 
                          role.name === "developer" ? "secondary" : "default"
                        }
                        onClose={!isSystemRole ? () => setDeleteConfirm({ isOpen: true, roleId: role.id, roleName: role.name }) : undefined}
                      >
                        {role.name}
                      </Chip>
                    );
                  })}
                </div>
              </div>
              <p className="text-xs text-slate-500 italic border-t pt-2 mt-2">
                Note: Standard roles (super_admin, admin, developer) have built-in permissions logic in the backend. New roles will only have basic access unless permissions are configured.
              </p>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={roleModal.onClose}>Close</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
