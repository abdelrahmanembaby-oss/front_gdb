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
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaUserShield, FaSearch, FaUserPlus, FaUserMinus, FaHome, FaArrowLeft } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { useAuth } from "../../hooks/useAuth";
import { ConfirmationModal } from "../../components/ConfirmationModal";

interface User {
  id: number;
  email: string;
  first_name: string;
  last_name?: string;
  created_at?: string;
  roles: string[];
}

interface PaginatedUsersResponse {
  items: User[];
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
    userId: number | null;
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
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["users", page, pageSize, searchQuery],
    queryFn: async () => {
      const res = await api.get<PaginatedUsersResponse>("/dev/users", {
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
      userId: number;
      role: string;
      action: "add" | "remove";
    }) => {
      await api.post("/dev/users/roles", {
        user_id: userId,
        role,
        action,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const handleRoleToggle = (
    userId: number,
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
      alert(error.response?.data?.detail || "Failed to update role");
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
                onPress={() => navigate("/devdashboard")}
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
                        <tr key={user.id} className="hover:bg-slate-50">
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
                                        : "secondary"
                                    }
                                    variant="flat"
                                  >
                                    {role === "super_admin"
                                      ? "Super Admin"
                                      : role === "admin"
                                      ? "Admin"
                                      : "Developer"}
                                  </Chip>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            {!isCurrentUser && (
                              <div className="flex gap-2 min-w-[200px]">
                                <Select
                                  size="sm"
                                  placeholder="Manage Roles"
                                  className="max-w-xs"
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
                                  <SelectItem 
                                    key={hasSuperAdmin ? "remove:super_admin" : "add:super_admin"}
                                    color={hasSuperAdmin ? "danger" : "warning"}
                                  >
                                    {hasSuperAdmin ? "Remove" : "Add"} Super Admin
                                  </SelectItem>
                                  <SelectItem 
                                    key={hasAdmin ? "remove:admin" : "add:admin"}
                                    color={hasAdmin ? "danger" : "success"}
                                  >
                                    {hasAdmin ? "Remove" : "Add"} Admin
                                  </SelectItem>
                                  <SelectItem 
                                    key={user.roles.includes("developer") ? "remove:developer" : "add:developer"}
                                    color={user.roles.includes("developer") ? "danger" : "secondary"}
                                  >
                                    {user.roles.includes("developer") ? "Remove" : "Add"} Developer
                                  </SelectItem>
                                </Select>
                              </div>
                            )}
                            {isCurrentUser && (
                              <span className="text-sm text-slate-500 italic">
                                Cannot modify your own roles
                              </span>
                            )}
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
          confirmModal.role === "super_admin" 
            ? "Super Admin" 
            : confirmModal.role === "admin" 
            ? "Admin" 
            : "Developer"
        } role ${confirmModal.action === "add" ? "to" : "from"}`}
        itemName={confirmModal.userName || undefined}
        confirmLabel={confirmModal.action === "add" ? "Add Role" : "Remove Role"}
        confirmColor={confirmModal.action === "add" ? "success" : "danger"}
        cancelLabel="Cancel"
      />
    </div>
  );
}
