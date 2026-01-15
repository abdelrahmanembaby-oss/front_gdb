import {
  Button,
  Card,
  CardBody,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  useDisclosure,
  addToast
} from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaArrowLeft, FaEdit, FaHome, FaPlus, FaTrash, FaSync } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import type { PaginatedToolResponse, Tool } from "../../types/api.types";

export default function Tools() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [toolType, setToolType] = useState<"tool" | "workflow">("tool");
  const [formType, setFormType] = useState<"tool" | "workflow">("tool");
  const [editingItem, setEditingItem] = useState<Tool | null>(null);
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");

  const {
    isOpen: isFormOpen,
    onOpen: onFormOpen,
    onClose: onFormClose,
  } = useDisclosure();

  const {
    isOpen: isDeleteOpen,
    onOpen: onDeleteOpen,
    onClose: onDeleteClose,
  } = useDisclosure();

  // Fetch tools or workflow tools based on selection
  const { data: toolsData, isLoading: toolsLoading } = useQuery({
    queryKey: ["tools", toolType],
    queryFn: async () => {
      const res = await api.get<PaginatedToolResponse>("/dev/tool", {
        params: { type: toolType },
      });
      return res.data;
    },
    enabled: true,
  });

  const createMutation = useMutation({
    mutationFn: async (payload: {
      name: string;
      display_name: string;
      type: "tool" | "workflow";
    }) => {
      const res = await api.post("/dev/tool", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools", toolType] });
      onFormClose();
      setModalMode(null);
      setName("");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      name?: string;
      display_name?: string;
      type?: "tool" | "workflow";
    }) => {
      const endpoint = `/dev/tool/${payload.id}`;
      const { id, ...body } = payload;
      const res = await api.put(endpoint, body);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools", toolType] });
      onFormClose();
      setModalMode(null);
      setEditingItem(null);
      setName("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const endpoint = `/dev/tool/${id}`;
      await api.delete(endpoint);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools", toolType] });
      onDeleteClose();
      setEditingItem(null);
    },
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<{
        added: number;
        updated: number;
        deleted: number;
        total_active: number;
      }>("/dev/sync-tools");
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      addToast({
        title: "Tools Synchronized",
        description: `Added: ${data.added}, Updated: ${data.updated}, Deleted: ${data.deleted}`,
        color: "success",
      });
    },
    onError: () => {
       addToast({
        title: "Sync Failed",
        description: "Could not synchronize tools.",
        color: "danger",
      });
    }
  });

  const handleAdd = () => {
    setName("");
    setDisplayName("");
    setFormType(toolType);
    setEditingItem(null);
    setModalMode("add");
    onFormOpen();
  };

  const handleEdit = (item: Tool) => {
    setEditingItem(item);
    setName(item.name);
    setDisplayName(item.display_name || "");
    setFormType(item.type);
    setModalMode("edit");
    onFormOpen();
  };

  const handleDelete = (item: Tool) => {
    setEditingItem(item);
    onDeleteOpen();
  };

  const handleSave = () => {
    if (!name.trim()) return;
    if (modalMode === "edit" && editingItem) {
      updateMutation.mutate({
        id: editingItem.id,
        name,
        display_name: displayName.trim() || name.trim(),
        type: formType,
      });
    } else {
      createMutation.mutate({
        name,
        display_name: displayName.trim() || name.trim(),
        type: formType,
      });
    }
  };

  const handleConfirmDelete = () => {
    if (editingItem) {
      deleteMutation.mutate(editingItem.id);
    }
  };

  const handleFormClose = () => {
    setModalMode(null);
    setEditingItem(null);
    onFormClose();
  };

  const items = toolsData?.items || [];
  const isLoading = toolsLoading;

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
                className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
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
                  Developer Dashboard - Tools
                </h1>
                <p className="text-slate-600">
                  Manage tools and workflow tools
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <Select
                size="lg"
                label="Tool Type"
                selectedKeys={[toolType]}
                onSelectionChange={(keys) => {
                  const selected = Array.from(keys)[0] as string;
                  const nextType = selected as "tool" | "workflow";
                  setToolType(nextType);
                  setFormType(nextType);
                  setName("");
                  setDisplayName("");
                  setEditingItem(null);
                  setModalMode(null);
                  onFormClose();
                }}
                className="w-[200px]"
                classNames={{
                  trigger:
                    "bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all",
                }}
              >
                <SelectItem key="tool">Tools</SelectItem>
                <SelectItem key="workflow">Workflow Tools</SelectItem>
              </Select>

              <Button
                color="secondary"
                startContent={<FaSync />}
                onPress={() => syncMutation.mutate()}
                isLoading={syncMutation.isPending}
                size="lg"
              >
                Sync Tools
              </Button>

              <Button
                color="primary"
                startContent={<FaPlus />}
                onPress={handleAdd}
                size="lg"
              >
                Add Tool
              </Button>
            </div>
          </div>
        </div>

        {/* Table */}
        <Card className="shadow-sm border border-slate-200">
          <CardBody className="p-0">
            <Table aria-label="Tools table">
              <TableHeader>
                <TableColumn>NAME</TableColumn>
                <TableColumn>DISPLAY NAME</TableColumn>
                <TableColumn>CREATED AT</TableColumn>
                <TableColumn>ACTIONS</TableColumn>
              </TableHeader>
              <TableBody
                isLoading={isLoading}
                emptyContent={
                  isLoading
                    ? "Loading..."
                    : `No ${toolType === "tool" ? "tools" : "workflow tools"} found`
                }
              >
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.name}</TableCell>
                    <TableCell>
                      {item.display_name || "—"}
                    </TableCell>
                    <TableCell>
                      {item.created_at
                        ? new Date(item.created_at).toLocaleDateString()
                        : "N/A"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          color="primary"
                          onPress={() => handleEdit(item)}
                        >
                          <FaEdit />
                        </Button>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          color="danger"
                          onPress={() => handleDelete(item)}
                        >
                          <FaTrash />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardBody>
        </Card>

        {/* Add/Edit Modal */}
        <Modal isOpen={isFormOpen} onClose={handleFormClose}>
          <ModalContent>
            <ModalHeader>
              {modalMode === "edit" ? "Edit Tool" : "Add Tool"}
            </ModalHeader>
            <ModalBody>
              <Input
                label="Name"
                placeholder="Enter name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleSave();
                  }
                }}
                autoFocus
              />
              <Select
                label="Type"
                selectedKeys={[formType]}
                onSelectionChange={(keys) => {
                  const selected = Array.from(keys)[0] as string;
                  setFormType(selected as "tool" | "workflow");
                }}
              >
                <SelectItem key="tool">Tool</SelectItem>
                <SelectItem key="workflow">Workflow</SelectItem>
              </Select>
              <Input
                label="Display Name"
                placeholder="e.g. Run Python"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={handleFormClose}>
                Cancel
              </Button>
              <Button
                color="primary"
                onPress={handleSave}
                isLoading={
                  modalMode === "edit"
                    ? updateMutation.isPending
                    : createMutation.isPending
                }
              >
                {modalMode === "edit" ? "Save" : "Add"}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>

        {/* Delete Modal */}
        <Modal isOpen={isDeleteOpen} onClose={onDeleteClose}>
          <ModalContent>
            <ModalHeader>Delete Tool</ModalHeader>
            <ModalBody>
              <p>
                Are you sure you want to delete "{editingItem?.name}"? This
                action cannot be undone.
              </p>
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onDeleteClose}>
                Cancel
              </Button>
              <Button
                color="danger"
                onPress={handleConfirmDelete}
                isLoading={deleteMutation.isPending}
              >
                Delete
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </div>
    </div>
  );
}
