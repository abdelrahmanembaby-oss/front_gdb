import {
  Button,
  Card,
  CardBody,
  Chip,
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
import { FaArrowLeft, FaEdit, FaHome, FaPlus, FaTrash, FaServer, FaMicrochip, FaMemory, FaDollarSign, FaChartBar, FaDatabase, FaPowerOff } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import type { Job, JobCreateRequest, JobUpdateRequest } from "../../types/api.types";
import { ConfirmationModal } from "../../components/ConfirmationModal";

export default function Jobs() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const formatPrice = (val: number) => {
    // Avoid scientific notation for very small numbers by using toFixed
    // and then stripping trailing zeros.
    return val.toFixed(10).replace(/\.?0+$/, "");
  };
  
  const [editingItem, setEditingItem] = useState<Job | null>(null);
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  
  // 1. Fetch Backend Defaults
  const { data: jobDefaults } = useQuery({
    queryKey: ["job-defaults"],
    queryFn: async () => {
      const res = await api.get<{
        cpu_rate: number;
        mem_rate: number;
        ssd_rate: number;
        base_fee: number;
        default_memory_mib: number;
        default_cpu: number;
      }>("/admin/config/defaults");
      return res.data;
    },
  });

  // Form State
  const [name, setName] = useState("");
  const [executor, setExecutor] = useState("cloud_run");
  const [identifier, setIdentifier] = useState("");
  const [cpu, setCpu] = useState("1.0");
  const [memoryMib, setMemoryMib] = useState("2048");
  const [cpuPrice, setCpuPrice] = useState("0.0");
  const [memoryPrice, setMemoryPrice] = useState("0.0");
  const [ssdPrice, setSsdPrice] = useState("0.0");
  const [ssdCount, setSsdCount] = useState("0");
  const [baseFee, setBaseFee] = useState("0.0");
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

  const {
    isOpen: isStatusOpen,
    onOpen: onStatusOpen,
    onClose: onStatusClose,
  } = useDisclosure();

  // Fetch jobs
  const { data: jobs, isLoading, isFetching } = useQuery({
    queryKey: ["jobs"],
    queryFn: async () => {
      const res = await api.get<Job[]>("/admin/jobs");
      return res.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: JobCreateRequest) => {
      const res = await api.post("/admin/jobs", payload);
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
      const res = await api.put(`/admin/jobs/${id}`, payload);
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
      await api.delete(`/admin/jobs/${id}`);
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
    
    // 💡 Use Backend Defaults if available
    setCpu(String(jobDefaults?.default_cpu ?? 1.0));
    setMemoryMib(String(jobDefaults?.default_memory_mib ?? 2048));
    setCpuPrice(formatPrice(jobDefaults?.cpu_rate ?? 0.0));
    setMemoryPrice(formatPrice(jobDefaults?.mem_rate ?? 0.0));
    setSsdPrice(formatPrice(jobDefaults?.ssd_rate ?? 0.0));
    setBaseFee(formatPrice(jobDefaults?.base_fee ?? 0.0));
    
    setSsdCount("0");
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
    setCpu(String(item.cpu));
    setMemoryMib(String(item.memory_mib));
    setCpuPrice(formatPrice(item.cpu_price_per_sec));
    setMemoryPrice(formatPrice(item.memory_price_per_sec));
    setSsdPrice(formatPrice(item.ssd_price_per_gb_sec));
    setSsdCount(String(item.ssd_count));
    setBaseFee(formatPrice(item.base_fee));
    setIsActive(item.is_active);
    setModalMode("edit");
    onFormOpen();
  };

  const handleDelete = (item: Job) => {
    setEditingItem(item);
    onDeleteOpen();
  };

  const handleStatusToggleClick = (item: Job) => {
    setEditingItem(item);
    onStatusOpen();
  };

  const handleStatusConfirm = () => {
    if (editingItem) {
      updateMutation.mutate({ 
        id: editingItem.id, 
        payload: { is_active: !editingItem.is_active } 
      });
      onStatusClose();
    }
  };

  const handleSave = () => {
    const payload = {
      name,
      executor,
      identifier,
      cpu: Number(cpu),
      memory_mib: Number(memoryMib),
      cpu_price_per_sec: Number(cpuPrice),
      memory_price_per_sec: Number(memoryPrice),
      ssd_price_per_gb_sec: Number(ssdPrice),
      ssd_count: Number(ssdCount),
      base_fee: Number(baseFee),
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
                  <TableRow key={item.id} className={item.is_active ? "" : "opacity-50 grayscale-[0.5] bg-slate-50/50"}>
                    <TableCell className="font-bold text-slate-700">
                      <div className="flex items-center gap-2">
                        <code className={`px-2 py-1 rounded ${item.is_active ? 'bg-slate-100 text-primary' : 'bg-slate-200 text-slate-500'}`}>{item.name}</code>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className={`uppercase text-xs font-bold px-2 py-1 rounded ${item.is_active ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-400'}`}>
                        {item.executor}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-slate-500">
                      {item.identifier}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                          <FaMicrochip size={10} /> {item.cpu} vCPU
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                          <FaMemory size={10} /> {(item.memory_mib / 1024).toFixed(1)} GB
                        </div>
                        {item.ssd_count > 0 && (
                          <div className={`flex items-center gap-2 text-xs font-bold ${item.is_active ? 'text-blue-600' : 'text-slate-400'}`}>
                            <FaDatabase size={10} /> {item.ssd_count}x SSD ({item.ssd_count * 375}GB)
                          </div>
                        )}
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
                        {item.ssd_count > 0 && (
                          <div className={`flex items-center gap-2 text-[10px] font-mono ${item.is_active ? 'text-blue-500' : 'text-slate-400'}`}>
                            SSD: ${item.ssd_price_per_gb_sec.toFixed(10)}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Chip size="sm" variant="flat" color={item.is_active ? "success" : "default"} className="font-black uppercase text-[10px]">
                          {item.is_active ? "Active" : "Inactive"}
                        </Chip>
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter ml-1">
                          {item.task_count || 0} Tasks Linked
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Tooltip content={item.is_active ? "Deactivate Tier" : "Activate Tier"}>
                          <Button
                            isIconOnly
                            size="sm"
                            variant="flat"
                            color={item.is_active ? "warning" : "success"}
                            onPress={() => handleStatusToggleClick(item)}
                            isLoading={updateMutation.isPending && editingItem?.id === item.id}
                          >
                            <FaPowerOff size={12} />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Edit Details">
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
                        <Tooltip content={item.task_count && item.task_count > 0 ? "Cannot delete tier with existing tasks" : "Delete Tier"}>
                          <span className="inline-block">
                            <Button
                              isIconOnly
                              size="sm"
                              variant="light"
                              color="danger"
                              isDisabled={item.task_count ? item.task_count > 0 : false}
                              onPress={() => handleDelete(item)}
                            >
                              <FaTrash />
                            </Button>
                          </span>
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
                  value={cpu}
                  onChange={(e) => setCpu(e.target.value)}
                  startContent={<FaMicrochip className="text-slate-400" />}
                />
                <Input
                  type="number"
                  label="Memory (MiB)"
                  value={memoryMib}
                  onChange={(e) => setMemoryMib(e.target.value)}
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
                    value={cpuPrice}
                    onChange={(e) => setCpuPrice(e.target.value)}
                    step="0.00000001"
                  />
                  <Input
                    type="number"
                    label="Mem $/sec"
                    value={memoryPrice}
                    onChange={(e) => setMemoryPrice(e.target.value)}
                    step="0.00000001"
                  />
                  <Input
                    type="number"
                    label="SSD $/GB/sec"
                    value={ssdPrice}
                    onChange={(e) => setSsdPrice(e.target.value)}
                    step="0.0000000001"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <Input
                    type="number"
                    label="Base Fee $"
                    value={baseFee}
                    onChange={(e) => setBaseFee(e.target.value)}
                  />
                  <Input
                    type="number"
                    label="Local SSD Count (375GB ea)"
                    value={ssdCount}
                    onChange={(e) => setSsdCount(e.target.value)}
                    startContent={<FaDatabase className="text-slate-400" />}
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

        {/* Deactivate/Activate Confirmation */}
        <ConfirmationModal 
          isOpen={isStatusOpen}
          onClose={onStatusClose}
          onConfirm={handleStatusConfirm}
          title={editingItem?.is_active ? "Deactivate Hardware Tier" : "Activate Hardware Tier"}
          message={editingItem?.is_active 
            ? "Are you sure you want to deactivate this tier? It will no longer be selectable for new tasks."
            : "Are you sure you want to reactivate this tier? It will become available for platform resource selection."
          }
          itemName={editingItem?.name}
          confirmLabel={editingItem?.is_active ? "Deactivate" : "Activate"}
          confirmColor={editingItem?.is_active ? "warning" : "success"}
        />

        {/* Delete Confirmation */}
        <ConfirmationModal
          isOpen={isDeleteOpen}
          onClose={onDeleteClose}
          onConfirm={() => editingItem && deleteMutation.mutate(editingItem.id)}
          title="Delete Hardware Tier"
          message="Are you sure you want to permanently delete this tier? This action cannot be undone."
          itemName={editingItem?.name}
          confirmLabel="Delete Permanently"
          confirmColor="danger"
        />
      </div>
    </div>
  );
}
 );
}
