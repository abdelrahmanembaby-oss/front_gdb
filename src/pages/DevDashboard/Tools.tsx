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
  useDisclosure
} from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaArrowLeft, FaEdit, FaHome, FaPlus, FaTrash } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import type { PaginatedToolResponse, Tool } from "../../types/api.types";

export default function Tools() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [toolType, setToolType] = useState<"tool" | "workflow">("tool");
  const [formType, setFormType] = useState<"tool" | "workflow">("tool");
  const [editingItem, setEditingItem] = useState<Tool | null>(null);
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [taskName, setTaskName] = useState("");

  const {
    isOpen: isAddOpen,
    onOpen: onAddOpen,
    onClose: onAddClose,
  } = useDisclosure();

  const {
    isOpen: isEditOpen,
    onOpen: onEditOpen,
    onClose: onEditClose,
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
      task_name?: string | null;
      type: "tool" | "workflow";
    }) => {
      const res = await api.post("/dev/tool", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools", toolType] });
      onAddClose();
      setName("");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      name?: string;
      display_name?: string;
      task_name?: string | null;
      type?: "tool" | "workflow";
    }) => {
      const endpoint = `/dev/tool/${payload.id}`;
      const { id, ...body } = payload;
      const res = await api.put(endpoint, body);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools", toolType] });
      onEditClose();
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

  const handleAdd = () => {
    setName("");
    setDisplayName("");
    setTaskName("");
    setFormType(toolType);
    onAddOpen();
  };

  const handleEdit = (item: Tool) => {
    setEditingItem(item);
    setName(item.name);
    setDisplayName(item.display_name || "");
    setTaskName(item.task_name || "");
    setFormType(item.type);
    onEditOpen();
  };

  const handleDelete = (item: Tool) => {
    setEditingItem(item);
    onDeleteOpen();
  };

  const handleSave = () => {
    if (!name.trim()) return;
    if (editingItem) {
      updateMutation.mutate({
        id: editingItem.id,
        name,
        display_name: displayName.trim() || name.trim(),
        task_name: taskName.trim() ? taskName.trim() : null,
        type: formType,
      });
    } else {
      createMutation.mutate({
        name,
        display_name: displayName.trim() || name.trim(),
        task_name: taskName.trim() ? taskName.trim() : null,
        type: formType,
      });
    }
  };

  const handleConfirmDelete = () => {
    if (editingItem) {
      deleteMutation.mutate(editingItem.id);
    }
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
                  setToolType(selected as "tool" | "workflow");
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
                <TableColumn>TASK NAME</TableColumn>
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
                      {item.task_name || "—"}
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

        {/* Add Modal */}
        <Modal isOpen={isAddOpen} onClose={onAddClose}>
          <ModalContent>
            <ModalHeader>Add Tool</ModalHeader>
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
              <Input
                label="Task Name"
                placeholder="e.g. run_python_task"
                value={taskName}
                onChange={(e) => setTaskName(e.target.value)}
              />
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onAddClose}>
                Cancel
              </Button>
              <Button
                color="primary"
                onPress={handleSave}
                isLoading={createMutation.isPending}
              >
                Add
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>

        {/* Edit Modal */}
        <Modal isOpen={isEditOpen} onClose={onEditClose}>
          <ModalContent>
            <ModalHeader>Edit Tool</ModalHeader>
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
              <Input
                label="Task Name"
                placeholder="e.g. run_python_task"
                value={taskName}
                onChange={(e) => setTaskName(e.target.value)}
              />
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onEditClose}>
                Cancel
              </Button>
              <Button
                color="primary"
                onPress={handleSave}
                isLoading={updateMutation.isPending}
              >
                Save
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
