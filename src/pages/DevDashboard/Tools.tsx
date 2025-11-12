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
import type {
  PaginatedToolResponse,
  PaginatedWorkflowToolResponse,
  Tool,
  WorkflowTool,
} from "../../types/api.types";

export default function Tools() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [toolType, setToolType] = useState<"tool" | "workflow-tool">("tool");
  const [editingItem, setEditingItem] = useState<Tool | WorkflowTool | null>(
    null
  );
  const [name, setName] = useState("");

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
      const endpoint = toolType === "tool" ? "/dev/tool" : "/dev/workflow-tool";
      const res = await api.get<
        PaginatedToolResponse | PaginatedWorkflowToolResponse
      >(endpoint);
      return res.data;
    },
    enabled: true,
  });

  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      const endpoint = toolType === "tool" ? "/dev/tool" : "/dev/workflow-tool";
      const res = await api.post(endpoint, { name });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools", toolType] });
      onAddClose();
      setName("");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const endpoint =
        toolType === "tool" ? `/dev/tool/${id}` : `/dev/workflow-tool/${id}`;
      const res = await api.put(endpoint, { name });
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
      const endpoint =
        toolType === "tool" ? `/dev/tool/${id}` : `/dev/workflow-tool/${id}`;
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
    onAddOpen();
  };

  const handleEdit = (item: Tool | WorkflowTool) => {
    setEditingItem(item);
    setName(item.name);
    onEditOpen();
  };

  const handleDelete = (item: Tool | WorkflowTool) => {
    setEditingItem(item);
    onDeleteOpen();
  };

  const handleSave = () => {
    if (!name.trim()) return;
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, name });
    } else {
      createMutation.mutate(name);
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
                  setToolType(selected as "tool" | "workflow-tool");
                }}
                className="w-[200px]"
                classNames={{
                  trigger:
                    "bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all",
                }}
              >
                <SelectItem key="tool">Tools</SelectItem>
                <SelectItem key="workflow-tool">Workflow Tools</SelectItem>
              </Select>

              <Button
                color="primary"
                startContent={<FaPlus />}
                onPress={handleAdd}
                size="lg"
              >
                Add {toolType === "tool" ? "Tool" : "Workflow Tool"}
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
                <TableColumn>CREATED AT</TableColumn>
                <TableColumn>ACTIONS</TableColumn>
              </TableHeader>
              <TableBody
                isLoading={isLoading}
                emptyContent={
                  isLoading
                    ? "Loading..."
                    : `No ${toolType === "tool" ? "tools" : "workflow tools"
                    } found`
                }
              >
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.name}</TableCell>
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
            <ModalHeader>
              Add {toolType === "tool" ? "Tool" : "Workflow Tool"}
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
            <ModalHeader>
              Edit {toolType === "tool" ? "Tool" : "Workflow Tool"}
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
            <ModalHeader>
              Delete {toolType === "tool" ? "Tool" : "Workflow Tool"}
            </ModalHeader>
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
