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
  addToast,
  Checkbox,
  Skeleton,
  Tooltip
} from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaArrowLeft, FaEdit, FaHome, FaPlus, FaTrash, FaServer, FaMicrochip, FaMemory, FaDollarSign, FaChartBar } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import type { Job, JobCreateRequest, JobUpdateRequest } from "../../types/api.types";

export default function Jobs() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [editingItem, setEditingItem] = useState<Job | null>(null);
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  
  // Form State
  const [name, setName] = useState("");
  const [executor, setExecutor] = useState("cloud_run");
  const [identifier, setIdentifier] = useState("");
  const [cpu, setCpu] = useState(1.0);
  const [memoryMib, setMemoryMib] = useState(2048);
  const [cpuPrice, setCpuPrice] = useState(0.00002400);
  const [memoryPrice, setMemoryPrice] = useState(0.00000250);
  const [baseFee, setBaseFee] = useState(0.0);
  const [isActive, setIsActive] = useState(true);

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

  // Fetch jobs
  const { data: jobs, isLoading, isFetching } = useQuery({
    queryKey: ["jobs"],
    queryFn: async () => {
      const res = await api.get<Job[]>("/dev/jobs");
      return res.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: JobCreateRequest) => {
      const res = await api.post("/dev/jobs", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      addToast({ title: "Job Created", color: "success" });
      onFormClose();
    },
    onError: (err: any) => {
      addToast({ title: "Error", description: err.response?.data?.detail || "Failed to create job", color: "danger" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number, payload: JobUpdateRequest }) => {
      const res = await api.put(`/dev/jobs/${id}`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      addToast({ title: "Job Updated", color: "success" });
      onFormClose();
    },
    onError: (err: any) => {
      addToast({ title: "Error", description: err.response?.data?.detail || "Failed to update job", color: "danger" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/dev/jobs/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      addToast({ title: "Job Deleted", color: "success" });
      onDeleteClose();
    },
    onError: (err: any) => {
      addToast({ title: "Error", description: err.response?.data?.detail || "Failed to delete job", color: "danger" });
    }
  });

  const resetForm = () => {
    setEditingItem(null);
    setName("");
    setExecutor("cloud_run");
    setIdentifier("");
    setCpu(1.0);
    setMemoryMib(2048);
    setCpuPrice(0.00002400);
    setMemoryPrice(0.00000250);
    setBaseFee(0.0);
    setIsActive(true);
  };

  const handleAdd = () => {
    resetForm();
    setModalMode("add");
    onFormOpen();
  };

  const handleEdit = (item: Job) => {
    setEditingItem(item);
    setName(item.name);
    setExecutor(item.executor);
    setIdentifier(item.identifier);
    setCpu(item.cpu);
    setMemoryMib(item.memory_mib);
    setCpuPrice(item.cpu_price_per_sec);
    setMemoryPrice(item.memory_price_per_sec);
    setBaseFee(item.base_fee);
    setIsActive(item.is_active);
    setModalMode("edit");
    onFormOpen();
  };

  const handleDelete = (item: Job) => {
    setEditingItem(item);
    onDeleteOpen();
  };

  const handleSave = () => {
    const payload = {
      name,
      executor,
      identifier,
      cpu,
      memory_mib: memoryMib,
      cpu_price_per_sec: cpuPrice,
      memory_price_per_sec: memoryPrice,
      base_fee: baseFee,
      is_active: isActive,
      config: editingItem?.config || {}
    };

    if (modalMode === "edit" && editingItem) {
      updateMutation.mutate({ id: editingItem.id, payload });
    } else {
      createMutation.mutate(payload as JobCreateRequest);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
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
                <h1 className="text-4xl font-bold text-slate-800 mb-2 flex items-center gap-3">
                  <FaServer className="text-slate-400" /> Hardware Tiers
                </h1>
                <p className="text-slate-600">
                  Manage compute resources, execution templates, and pricing
                </p>
              </div>
            </div>

            <Button
              color="primary"
              startContent={<FaPlus />}
              onPress={handleAdd}
              className="font-bold shadow-md"
            >
              Add Tier
            </Button>
          </div>
        </div>

        {/* Table */}
        <Card className="shadow-sm border border-slate-200">
          <CardBody className="p-0 relative">
            {isFetching && (
              <div className="absolute inset-0 bg-white/60 flex flex-col gap-4 justify-center items-center backdrop-blur-sm rounded-lg z-10">
                {[...Array(3)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg max-w-5xl" />
                ))}
              </div>
            )}
            <Table aria-label="Hardware tiers table">
              <TableHeader>
                <TableColumn>NAME</TableColumn>
                <TableColumn>EXECUTOR</TableColumn>
                <TableColumn>IDENTIFIER</TableColumn>
                <TableColumn>RESOURCES</TableColumn>
                <TableColumn>PRICING (SEC)</TableColumn>
                <TableColumn>STATUS</TableColumn>
                <TableColumn>ACTIONS</TableColumn>
              </TableHeader>
              <TableBody
                isLoading={isLoading}
                emptyContent={isLoading ? "Loading..." : "No hardware tiers found"}
              >
                {(jobs || []).map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-bold text-slate-700">
                      <div className="flex items-center gap-2">
                        <code className="bg-slate-100 px-2 py-1 rounded text-primary">{item.name}</code>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="uppercase text-xs font-bold bg-blue-50 text-blue-600 px-2 py-1 rounded">
                        {item.executor}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-slate-500">
                      {item.identifier}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 text-xs text-slate-600">
                          <FaMicrochip size={10} /> {item.cpu} vCPU
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600">
                          <FaMemory size={10} /> {(item.memory_mib / 1024).toFixed(1)} GB
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                          CPU: ${item.cpu_price_per_sec.toFixed(8)}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                          MEM: ${item.memory_price_per_sec.toFixed(8)}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${item.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {item.is_active ? "Active" : "Inactive"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Tooltip content="View Analytics">
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            color="secondary"
                            onPress={() => navigate(`/devdashboard/performance?jobId=${item.id}`)}
                          >
                            <FaChartBar />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Edit Tier">
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            color="primary"
                            onPress={() => handleEdit(item)}
                          >
                            <FaEdit />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Delete Tier">
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            color="danger"
                            onPress={() => handleDelete(item)}
                          >
                            <FaTrash />
                          </Button>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardBody>
        </Card>

        {/* Add/Edit Modal */}
        <Modal isOpen={isFormOpen} onClose={onFormClose} size="2xl">
          <ModalContent>
            <ModalHeader>
              {modalMode === "edit" ? "Edit Hardware Tier" : "Add Hardware Tier"}
            </ModalHeader>
            <ModalBody className="gap-6 py-6">
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Tier Name"
                  placeholder="e.g. medium_2"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  isRequired
                />
                <Select
                  label="Executor"
                  selectedKeys={[executor]}
                  onSelectionChange={(keys) => setExecutor(Array.from(keys)[0] as string)}
                >
                  <SelectItem key="cloud_run">Cloud Run</SelectItem>
                  <SelectItem key="celery">Celery</SelectItem>
                  <SelectItem key="batch">GCP Batch</SelectItem>
                </Select>
              </div>

              <Input
                label="Provider Identifier"
                placeholder="GCP Job name or Queue name"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                isRequired
                description="The exact name used by the execution backend"
              />

              <div className="grid grid-cols-2 gap-4">
                <Input
                  type="number"
                  label="vCPU Cores"
                  value={String(cpu)}
                  onChange={(e) => setCpu(Number(e.target.value))}
                  startContent={<FaMicrochip className="text-slate-400" />}
                />
                <Input
                  type="number"
                  label="Memory (MiB)"
                  value={String(memoryMib)}
                  onChange={(e) => setMemoryMib(Number(e.target.value))}
                  startContent={<FaMemory className="text-slate-400" />}
                />
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                <h3 className="text-xs font-bold text-slate-500 uppercase mb-4 flex items-center gap-2">
                  <FaDollarSign /> Pricing Configuration
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <Input
                    type="number"
                    label="CPU $/sec"
                    value={String(cpuPrice)}
                    onChange={(e) => setCpuPrice(Number(e.target.value))}
                    step="0.00000001"
                  />
                  <Input
                    type="number"
                    label="Mem $/sec"
                    value={String(memoryPrice)}
                    onChange={(e) => setMemoryPrice(Number(e.target.value))}
                    step="0.00000001"
                  />
                  <Input
                    type="number"
                    label="Base Fee $"
                    value={String(baseFee)}
                    onChange={(e) => setBaseFee(Number(e.target.value))}
                  />
                </div>
              </div>

              <Checkbox isSelected={isActive} onValueChange={setIsActive}>
                Enable this tier for selection
              </Checkbox>
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onFormClose}>
                Cancel
              </Button>
              <Button
                color="primary"
                onPress={handleSave}
                isLoading={createMutation.isPending || updateMutation.isPending}
              >
                {modalMode === "edit" ? "Save Changes" : "Create Tier"}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>

        {/* Delete Modal */}
        <Modal isOpen={isDeleteOpen} onClose={onDeleteClose}>
          <ModalContent>
            <ModalHeader>Delete Hardware Tier</ModalHeader>
            <ModalBody>
              <p>
                Are you sure you want to delete the tier <code className="text-danger font-bold">{editingItem?.name}</code>? 
                Existing tasks using this tier will keep their reference, but no new tasks can be scheduled on it.
              </p>
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onDeleteClose}>
                Cancel
              </Button>
              <Button
                color="danger"
                onPress={() => editingItem && deleteMutation.mutate(editingItem.id)}
                isLoading={deleteMutation.isPending}
              >
                Delete Tier
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </div>
    </div>
  );
}
