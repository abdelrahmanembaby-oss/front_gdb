import {
  Button,
  Card,
  CardBody,
  Chip,
  Input,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Skeleton,
  Pagination,
  Select,
  SelectItem,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
  Textarea,
  addToast,
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { 
  FaArrowLeft, 
  FaFilter, 
  FaSearch, 
  FaBox, 
  FaCheckCircle, 
  FaExclamationCircle, 
  FaShieldAlt, 
  FaEdit, 
  FaCopy,
  FaGlobe,
  FaTerminal,
  FaCode,
  FaPlus,
  FaTrash
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import type { Dependency, PaginatedDependencyResponse, DependencyUpdateRequest } from "../../types/api.types";

export default function ThirdPartyGovernanceHub() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  // Modals
  const { isOpen: isEditOpen, onOpen: onEditOpen, onClose: onEditClose } = useDisclosure();
  const { isOpen: isCreateOpen, onOpen: onCreateOpen, onClose: onCreateClose } = useDisclosure();

  // Filter State
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  // Form State
  const [selectedDep, setSelectedDep] = useState<Dependency | null>(null);
  const [formState, setFormState] = useState<DependencyUpdateRequest & { name?: string, version_hint?: string }>({});

  // Fetch Dependencies
  const { data: reportData, isFetching } = useQuery({
    queryKey: ["third-party-governance-registry", categoryFilter, statusFilter, searchTerm, page, pageSize],
    queryFn: async () => {
      const params: any = {
        page,
        page_size: pageSize,
      };
      if (categoryFilter !== "all") params.category = categoryFilter;
      if (statusFilter !== "all") params.status = statusFilter;
      if (searchTerm) params.q = searchTerm;

      const res = await api.get<PaginatedDependencyResponse>("/dev/dependencies", { params });
      return res.data;
    },
  });

  // Mutation: Create/Update Dependency
  const saveMutation = useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: any }) => {
      if (id) {
        return api.patch(`/dev/dependencies/${id}`, data);
      }
      return api.post("/dev/dependencies", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["third-party-governance-registry"] });
      addToast({ title: "Success", description: "Entry saved successfully", color: "success" });
      onEditClose();
      onCreateClose();
    },
    onError: (err: any) => {
      addToast({ title: "Error", description: err.response?.data?.detail || "Action failed", color: "danger" });
    }
  });

  const handleSearch = () => {
    setSearchTerm(searchInput);
    setPage(page);
  };

  const openEditModal = (dep: Dependency) => {
    setSelectedDep(dep);
    setFormState({
      status: dep.status,
      category: dep.category,
      license: dep.license || "",
      citation: dep.citation || ""
    });
    onEditOpen();
  };

  const openCreateModal = () => {
    setFormState({
      name: "",
      category: "package",
      status: "pending",
      license: "",
      citation: "",
      version_hint: ""
    });
    onCreateOpen();
  };

  const handleSave = (id?: number) => {
    saveMutation.mutate({ id, data: formState });
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return api.delete(`/dev/dependencies/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["third-party-governance-registry"] });
      addToast({ title: "Deleted", description: "Entry removed from registry", color: "success" });
    },
    onError: (err: any) => {
      addToast({ title: "Error", description: err.response?.data?.detail || "Delete failed", color: "danger" });
    }
  });

  const handleDelete = (id: number, name: string) => {
    if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
      deleteMutation.mutate(id);
    }
  };

  const copyApprovedToClipboard = () => {
    const approved = reportData?.items.filter(p => p.status === 'approved' || p.status === 'native') || [];
    const text = approved.map(p => `"${p.name}"`).join(",\n");
    navigator.clipboard.writeText(text);
    addToast({ title: "Copied!", description: "List copied to clipboard", color: "primary" });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "native": return "success";
      case "pending": return "warning";
      case "approved": return "primary";
      case "rejected": return "danger";
      default: return "default";
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "package": return <FaBox size={14} />;
      case "api": return <FaGlobe size={14} />;
      case "system": return <FaTerminal size={14} />;
      case "static": return <FaCode size={14} />;
      default: return <FaBox size={14} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button startContent={<FaArrowLeft />} variant="flat" onPress={() => navigate("/devdashboard")}>Back</Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-800">Third-Party Governance Hub</h1>
              <p className="text-slate-600">Audit packages, APIs, and system tools for security and compliance.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button 
                color="primary" 
                variant="flat"
                startContent={<FaPlus />} 
                onPress={openCreateModal}
                className="font-bold"
            >
                Register New
            </Button>
            <Button 
                color="secondary" 
                variant="shadow" 
                startContent={<FaCopy />} 
                onPress={copyApprovedToClipboard}
                className="font-bold"
            >
                Export Approved
            </Button>
          </div>
        </div>

        {/* Filters */}
        <Card className="border border-slate-200 shadow-sm">
          <CardBody className="p-6">
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex-1 min-w-[250px]">
                <Input
                  label="Search Governance Registry"
                  placeholder="Name..."
                  labelPlacement="outside"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  startContent={<FaSearch className="text-slate-400" />}
                  isClearable
                  onClear={() => { setSearchInput(""); setSearchTerm(""); }}
                  classNames={{label: "text-xs font-semibold uppercase text-slate-500"}}
                />
              </div>
              <Select 
                label="Category" 
                labelPlacement="outside" 
                className="w-48"
                selectedKeys={new Set([categoryFilter])}
                onSelectionChange={(keys) => setCategoryFilter(Array.from(keys)[0] as string)}
                classNames={{label: "text-xs font-semibold uppercase text-slate-500"}}
              >
                <SelectItem key="all">All Categories</SelectItem>
                <SelectItem key="package">Python Packages</SelectItem>
                <SelectItem key="api">External APIs</SelectItem>
                <SelectItem key="system">System Tools</SelectItem>
                <SelectItem key="static">Frontend Assets</SelectItem>
              </Select>
              <Select 
                label="Status" 
                labelPlacement="outside" 
                className="w-48"
                selectedKeys={new Set([statusFilter])}
                onSelectionChange={(keys) => setStatusFilter(Array.from(keys)[0] as string)}
                classNames={{label: "text-xs font-semibold uppercase text-slate-500"}}
              >
                <SelectItem key="all">All Statuses</SelectItem>
                <SelectItem key="pending">Pending Review</SelectItem>
                <SelectItem key="native">Native / Built-in</SelectItem>
                <SelectItem key="approved">Approved</SelectItem>
                <SelectItem key="rejected">Rejected</SelectItem>
              </Select>
              <Button color="primary" startContent={<FaFilter />} onPress={handleSearch} isLoading={isFetching} className="font-semibold px-8">Apply Filters</Button>
            </div>
          </CardBody>
        </Card>

        {/* Table */}
        <Card className="border border-slate-200 shadow-sm overflow-hidden">
          <Table aria-label="Governance table" removeWrapper classNames={{ th: "bg-slate-800 text-white font-bold uppercase text-[11px]", td: "py-4 text-slate-700" }}>
            <TableHeader>
              <TableColumn>Entity Name</TableColumn>
              <TableColumn>Category</TableColumn>
              <TableColumn>Status</TableColumn>
              <TableColumn>License</TableColumn>
              <TableColumn>First Seen</TableColumn>
              <TableColumn className="text-right">Actions</TableColumn>
            </TableHeader>
            <TableBody items={reportData?.items || []} emptyContent="No entries found in governance registry.">
              {(item) => (
                <TableRow key={item.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/30">
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="bg-slate-100 p-2 rounded-lg text-slate-500">
                        {getCategoryIcon(item.category)}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-900">{item.name}</span>
                        {item.version_hint && <span className="text-[10px] font-mono text-slate-400">Hint: {item.version_hint}</span>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs font-semibold text-slate-500 uppercase">{item.category}</span>
                  </TableCell>
                  <TableCell>
                    <Chip size="sm" variant="flat" color={getStatusColor(item.status)} className="font-black uppercase text-[10px]">
                      {item.status}
                    </Chip>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm font-medium text-slate-600">{item.license || "—"}</span>
                  </TableCell>
                  <TableCell>
                    <span className="text-[10px] text-slate-400">
                      {new Date(item.first_seen_at).toLocaleDateString()}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button isIconOnly size="sm" variant="light" onPress={() => openEditModal(item)}>
                        <FaEdit className="text-slate-400 hover:text-primary transition-colors" />
                      </Button>
                      <Button 
                        isIconOnly 
                        size="sm" 
                        variant="light" 
                        color="danger" 
                        onPress={() => handleDelete(item.id, item.name)}
                        isLoading={deleteMutation.isPending && deleteMutation.variables === item.id}
                      >
                        <FaTrash className="text-slate-400 hover:text-danger transition-colors" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {isFetching && <div className="p-8 space-y-4"><Skeleton className="h-12 w-full rounded-lg" /><Skeleton className="h-12 w-full rounded-lg" /></div>}
        </Card>

        {/* Pagination */}
        {reportData && reportData.total > pageSize && (
          <div className="mt-8 flex justify-center">
            <Pagination total={Math.ceil(reportData.total / pageSize)} page={page} showControls onChange={(p) => setPage(p)} />
          </div>
        )}
      </div>

      {/* Create Modal */}
      <Modal isOpen={isCreateOpen} onClose={onCreateClose} size="lg">
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <FaPlus className="text-primary" />
              <span>Register New Entity</span>
            </div>
          </ModalHeader>
          <ModalBody className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
                <Input 
                    label="Entity Name" 
                    placeholder="e.g. gdal, openai, numpy" 
                    variant="bordered"
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                />
                <Select 
                    label="Category" 
                    variant="bordered"
                    selectedKeys={new Set(formState.category ? [formState.category] : [])}
                    onSelectionChange={(keys) => setFormState({ ...formState, category: Array.from(keys)[0] as string })}
                >
                    <SelectItem key="package">Python Package</SelectItem>
                    <SelectItem key="api">External API</SelectItem>
                    <SelectItem key="system">System Tool</SelectItem>
                    <SelectItem key="static">Frontend Asset</SelectItem>
                </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <Select 
                    label="Initial Status" 
                    variant="bordered"
                    selectedKeys={new Set(formState.status ? [formState.status] : [])}
                    onSelectionChange={(keys) => setFormState({ ...formState, status: Array.from(keys)[0] as string })}
                >
                    <SelectItem key="native" startContent={<FaCheckCircle className="text-success" />}>Native / Built-in</SelectItem>
                    <SelectItem key="approved" startContent={<FaCheckCircle className="text-primary" />}>Approved</SelectItem>
                    <SelectItem key="pending" startContent={<FaExclamationCircle className="text-warning" />}>Pending Review</SelectItem>
                    <SelectItem key="rejected" startContent={<FaShieldAlt className="text-danger" />}>Rejected</SelectItem>
                </Select>
                <Input 
                    label="Version Hint" 
                    placeholder="e.g. >= 3.8" 
                    variant="bordered"
                    value={formState.version_hint}
                    onChange={(e) => setFormState({ ...formState, version_hint: e.target.value })}
                />
            </div>

            <Input 
              label="License" 
              placeholder="e.g. MIT, Apache-2.0, Proprietary" 
              variant="bordered"
              value={formState.license}
              onChange={(e) => setFormState({ ...formState, license: e.target.value })}
            />

            <Textarea 
              label="Citation / Legal Notes" 
              placeholder="Internal notes or required attribution text..." 
              variant="bordered"
              minRows={3}
              value={formState.citation}
              onChange={(e) => setFormState({ ...formState, citation: e.target.value })}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={onCreateClose}>Cancel</Button>
            <Button color="primary" onPress={() => handleSave()} isLoading={saveMutation.isPending}>Register Entity</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={isEditOpen} onClose={onEditClose} size="lg">
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <FaShieldAlt className="text-primary" />
              <span>Audit Entity: {selectedDep?.name}</span>
            </div>
          </ModalHeader>
          <ModalBody className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Select 
                label="Category" 
                variant="bordered"
                selectedKeys={new Set(formState.category ? [formState.category] : [])}
                onSelectionChange={(keys) => setFormState({ ...formState, category: Array.from(keys)[0] as string })}
              >
                <SelectItem key="package">Python Package</SelectItem>
                <SelectItem key="api">External API</SelectItem>
                <SelectItem key="system">System Tool</SelectItem>
                <SelectItem key="static">Frontend Asset</SelectItem>
              </Select>

              <Select 
                label="Audit Status" 
                variant="bordered"
                selectedKeys={new Set(formState.status ? [formState.status] : [])}
                onSelectionChange={(keys) => setFormState({ ...formState, status: Array.from(keys)[0] as string })}
              >
                <SelectItem key="native" startContent={<FaCheckCircle className="text-success" />}>Native / Built-in</SelectItem>
                <SelectItem key="approved" startContent={<FaCheckCircle className="text-primary" />}>Approved</SelectItem>
                <SelectItem key="pending" startContent={<FaExclamationCircle className="text-warning" />}>Pending Review</SelectItem>
                <SelectItem key="rejected" startContent={<FaShieldAlt className="text-danger" />}>Rejected</SelectItem>
              </Select>
            </div>

            <Input 
              label="License" 
              placeholder="e.g. MIT, Apache-2.0, Proprietary" 
              variant="bordered"
              value={formState.license}
              onChange={(e) => setFormState({ ...formState, license: e.target.value })}
            />

            <Textarea 
              label="Citation / Attribution / Legal Notes" 
              placeholder="Internal notes or required attribution text..." 
              variant="bordered"
              minRows={3}
              value={formState.citation}
              onChange={(e) => setFormState({ ...formState, citation: e.target.value })}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={onEditClose}>Cancel</Button>
            <Button color="primary" onPress={() => handleSave(selectedDep?.id)} isLoading={saveMutation.isPending}>Save Changes</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
