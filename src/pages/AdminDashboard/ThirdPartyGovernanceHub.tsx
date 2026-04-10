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
  FaHome,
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
  FaTrash,
  FaGithub,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import DependencyLogsModal from "../../components/dev/DependencyLogsModal";
import type {
  Dependency,
  DependencyLinks,
  PaginatedDependencyResponse,
  DependencyUpdateRequest,
  DependencyCreateRequest,
} from "../../types/api.types";

export default function ThirdPartyGovernanceHub() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { isOpen: isEditOpen, onOpen: onEditOpen, onClose: onEditClose } = useDisclosure();
  const { isOpen: isCreateOpen, onOpen: onCreateOpen, onClose: onCreateClose } = useDisclosure();
  const { isOpen: isLogsOpen, onOpen: onLogsOpen, onClose: onLogsClose } = useDisclosure();

  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [selectedDep, setSelectedDep] = useState<Dependency | null>(null);
  const [logsDep, setLogsDep] = useState<Dependency | null>(null);
  const [logsPage, setLogsPage] = useState(1);
  const [formState, setFormState] = useState<
    DependencyUpdateRequest & Partial<DependencyCreateRequest>
  >({});

  const { data: reportData, isFetching } = useQuery({
    queryKey: ["third-party-governance-registry", categoryFilter, statusFilter, searchTerm, page, pageSize],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page,
        page_size: pageSize,
      };

      if (categoryFilter !== "all") params.category = categoryFilter;
      if (statusFilter !== "all") params.status = statusFilter;
      if (searchTerm) params.q = searchTerm;

      const res = await api.get<PaginatedDependencyResponse>("/admin/dependencies", { params });
      return res.data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: DependencyUpdateRequest | DependencyCreateRequest }) => {
      if (id) {
        return api.patch(`/admin/dependencies/${id}`, data);
      }
      return api.post("/admin/dependencies", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["third-party-governance-registry"] });
      addToast({
        title: "Success",
        description: "Entry saved successfully",
        color: "success",
      });
      onEditClose();
      onCreateClose();
    },
    onError: (err: any) => {
      addToast({
        title: "Error",
        description: err.response?.data?.detail || "Action failed",
        color: "danger",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return api.delete(`/admin/dependencies/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["third-party-governance-registry"] });
      addToast({
        title: "Deleted",
        description: "Entry removed from registry",
        color: "success",
      });
    },
    onError: (err: any) => {
      addToast({
        title: "Error",
        description: err.response?.data?.detail || "Delete failed",
        color: "danger",
      });
    },
  });

  const handleSearch = () => {
    setSearchTerm(searchInput);
    setPage(1);
  };

  const openEditModal = (dep: Dependency) => {
    setSelectedDep(dep);
    setFormState({
      status: dep.status,
      category: dep.category,
      license: dep.license || "",
      citation: dep.citation || "",
      rejection_reason: dep.rejection_reason || "",
      links: dep.links || {},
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
      rejection_reason: "",
      version_hint: "",
      links: {},
    });
    onCreateOpen();
  };

  const setLink = (key: keyof DependencyLinks, value: string) => {
    setFormState((prev) => ({
      ...prev,
      links: { ...(prev.links || {}), [key]: value || undefined },
    }));
  };

  const openLogsModal = (dep: Dependency) => {
    setLogsDep(dep);
    setLogsPage(1);
    onLogsOpen();
  };

  const handleSave = (id?: number) => {
    saveMutation.mutate({
      id,
      data: formState as DependencyUpdateRequest & DependencyCreateRequest,
    });
  };

  const handleDelete = (id: number, name: string) => {
    if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
      deleteMutation.mutate(id);
    }
  };

  const copyApprovedToClipboard = () => {
    const approved =
      reportData?.items.filter((p) => p.status === "approved" || p.status === "native") || [];
    const text = approved.map((p) => `"${p.name}"`).join(",\n");
    navigator.clipboard.writeText(text);
    addToast({
      title: "Copied!",
      description: "List copied to clipboard",
      color: "primary",
    });
  };

  const getStatusColor = (
    status: string
  ): "success" | "warning" | "primary" | "danger" | "default" => {
    switch (status) {
      case "native":
        return "success";
      case "pending":
        return "warning";
      case "approved":
        return "primary";
      case "rejected":
        return "danger";
      default:
        return "default";
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "package":
        return <FaBox size={14} />;
      case "api":
        return <FaGlobe size={14} />;
      case "system":
        return <FaTerminal size={14} />;
      case "static":
        return <FaCode size={14} />;
      default:
        return <FaBox size={14} />;
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case "package":
        return "Backend Packages";
      case "api":
        return "External APIs";
      case "system":
        return "System Tools";
      case "static":
        return "Frontend Packages";
      default:
        return category;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans">
      <div className="mx-auto max-w-7xl space-y-6">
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
              onPress={() => navigate("/admindashboard")}
              variant="flat"
              className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
            >
              Back to Dashboard
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-800">Third-Party Governance Hub</h1>
              <p className="text-slate-600">
                Audit packages, APIs, and system tools for security and compliance.
              </p>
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

        <Card className="border border-slate-200 shadow-sm">
          <CardBody className="p-6">
            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-[250px] flex-1">
                <Input
                  label="Search Governance Registry"
                  placeholder="Name..."
                  labelPlacement="outside"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  startContent={<FaSearch className="text-slate-400" />}
                  isClearable
                  onClear={() => {
                    setSearchInput("");
                    setSearchTerm("");
                    setPage(1);
                  }}
                  classNames={{ label: "text-xs font-semibold uppercase text-slate-500" }}
                />
              </div>

              <Select
                label="Category"
                labelPlacement="outside"
                className="w-48"
                selectedKeys={new Set([categoryFilter])}
                onSelectionChange={(keys) => {
                  setCategoryFilter(Array.from(keys)[0] as string);
                  setPage(1);
                }}
                classNames={{ label: "text-xs font-semibold uppercase text-slate-500" }}
              >
                <SelectItem key="all">All Categories</SelectItem>
                <SelectItem key="package">Backend Packages</SelectItem>
                <SelectItem key="api">External APIs</SelectItem>
                <SelectItem key="system">System Tools</SelectItem>
                <SelectItem key="static">Frontend Packages</SelectItem>
              </Select>

              <Select
                label="Status"
                labelPlacement="outside"
                className="w-48"
                selectedKeys={new Set([statusFilter])}
                onSelectionChange={(keys) => {
                  setStatusFilter(Array.from(keys)[0] as string);
                  setPage(1);
                }}
                classNames={{ label: "text-xs font-semibold uppercase text-slate-500" }}
              >
                <SelectItem key="all">All Statuses</SelectItem>
                <SelectItem key="pending">Pending Review</SelectItem>
                <SelectItem key="native">Native / Built-in</SelectItem>
                <SelectItem key="approved">Approved</SelectItem>
                <SelectItem key="rejected">Rejected</SelectItem>
              </Select>

              <Button
                color="primary"
                startContent={<FaFilter />}
                onPress={handleSearch}
                isLoading={isFetching}
                className="px-8 font-semibold"
              >
                Apply Filters
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card className="overflow-hidden border border-slate-200 shadow-sm">
          <Table
            aria-label="Governance table"
            removeWrapper
            classNames={{
              th: "bg-slate-800 text-white font-bold uppercase text-[11px]",
              td: "py-4 text-slate-700",
            }}
          >
            <TableHeader>
              <TableColumn>Entity Name</TableColumn>
              <TableColumn>Category</TableColumn>
              <TableColumn>Status</TableColumn>
              <TableColumn>Install Count</TableColumn>
              <TableColumn>License</TableColumn>
              <TableColumn>Source</TableColumn>
              <TableColumn>Last Seen</TableColumn>
              <TableColumn>Notes</TableColumn>
              <TableColumn className="text-right">Actions</TableColumn>
            </TableHeader>

            <TableBody
              items={reportData?.items || []}
              emptyContent="No entries found in governance registry."
            >
              {(item: Dependency) => (
                <TableRow
                  key={item.id}
                  className="last:border-0 border-b border-slate-100 hover:bg-slate-50/30"
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-slate-100 p-2 text-slate-500">
                        {getCategoryIcon(item.category)}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-bold text-slate-900">{item.name}</span>
                        {item.version_hint && (
                          <span className="text-[10px] font-mono text-slate-400">
                            Hint: {item.version_hint}
                          </span>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <span className="text-xs font-semibold uppercase text-slate-500">
                      {getCategoryLabel(item.category)}
                    </span>
                  </TableCell>

                  <TableCell>
                    <Chip
                      size="sm"
                      variant="flat"
                      color={getStatusColor(item.status)}
                      className="text-[10px] font-black uppercase"
                    >
                      {item.status}
                    </Chip>
                  </TableCell>

                  <TableCell>
                    <Button
                      size="sm"
                      variant="flat"
                      className="min-w-0 rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700"
                      onPress={() => openLogsModal(item)}
                    >
                      {item.usage_count ?? 0} installs
                    </Button>
                  </TableCell>

                  <TableCell>
                    <span className="text-sm font-medium text-slate-600">
                      {item.license || "—"}
                    </span>
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-2">
                      {item.links?.github ? (
                        <a
                          href={item.links.github}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-xs font-bold text-[#2C798C] hover:text-primary transition-colors bg-[#2C798C]/10 px-2.5 py-1.5 rounded-lg border border-[#2C798C]/20 shadow-sm"
                        >
                          <FaGithub size={14} /> GitHub
                        </a>
                      ) : null}
                      {item.links?.homepage ? (
                        <a
                          href={item.links.homepage}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-secondary transition-colors bg-slate-100 px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-sm"
                        >
                          <FaGlobe size={13} /> Website
                        </a>
                      ) : null}
                      {!item.links?.github && !item.links?.homepage && (
                        <span className="text-xs text-slate-400 font-medium italic">No links available</span>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    <span className="text-[10px] text-slate-400">
                      {new Date(item.last_reported_at).toLocaleString()}
                    </span>
                  </TableCell>

                  <TableCell>
                    {item.rejection_reason ? (
                      <div className="max-w-[220px] whitespace-pre-wrap break-words text-xs text-danger-600">
                        {item.rejection_reason}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </TableCell>

                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        isIconOnly
                        size="sm"
                        variant="light"
                        onPress={() => openEditModal(item)}
                      >
                        <FaEdit className="text-slate-400 transition-colors hover:text-primary" />
                      </Button>

                      <Button
                        isIconOnly
                        size="sm"
                        variant="light"
                        color="danger"
                        onPress={() => handleDelete(item.id, item.name)}
                        isLoading={deleteMutation.isPending && deleteMutation.variables === item.id}
                      >
                        <FaTrash className="text-slate-400 transition-colors hover:text-danger" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {isFetching && (
            <div className="space-y-4 p-8">
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-12 w-full rounded-lg" />
            </div>
          )}
        </Card>

        {reportData && reportData.total > pageSize && (
          <div className="mt-8 flex justify-center">
            <Pagination
              total={Math.ceil(reportData.total / pageSize)}
              page={page}
              showControls
              onChange={(p) => setPage(p)}
            />
          </div>
        )}
      </div>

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
                value={formState.name || ""}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              />

              <Select
                label="Category"
                variant="bordered"
                selectedKeys={new Set(formState.category ? [formState.category] : [])}
                onSelectionChange={(keys) =>
                  setFormState({ ...formState, category: Array.from(keys)[0] as string })
                }
              >
                <SelectItem key="package">Backend Package</SelectItem>
                <SelectItem key="api">External API</SelectItem>
                <SelectItem key="system">System Tool</SelectItem>
                <SelectItem key="static">Frontend Package</SelectItem>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Initial Status"
                variant="bordered"
                selectedKeys={new Set(formState.status ? [formState.status] : [])}
                onSelectionChange={(keys) =>
                  setFormState({ ...formState, status: Array.from(keys)[0] as string })
                }
              >
                <SelectItem key="native" startContent={<FaCheckCircle className="text-success" />}>
                  Native / Built-in
                </SelectItem>
                <SelectItem key="approved" startContent={<FaCheckCircle className="text-primary" />}>
                  Approved
                </SelectItem>
                <SelectItem key="pending" startContent={<FaExclamationCircle className="text-warning" />}>
                  Pending Review
                </SelectItem>
                <SelectItem key="rejected" startContent={<FaShieldAlt className="text-danger" />}>
                  Rejected
                </SelectItem>
              </Select>

              <Input
                label="Version Hint"
                placeholder="e.g. >= 3.8"
                variant="bordered"
                value={formState.version_hint || ""}
                onChange={(e) => setFormState({ ...formState, version_hint: e.target.value })}
              />
            </div>

            <Input
              label="License"
              placeholder="e.g. MIT, Apache-2.0, Proprietary"
              variant="bordered"
              value={formState.license || ""}
              onChange={(e) => setFormState({ ...formState, license: e.target.value })}
            />

            <Textarea
              label="Rejection Reason"
              placeholder="Required only if status is rejected..."
              variant="bordered"
              minRows={2}
              value={formState.rejection_reason || ""}
              onChange={(e) => setFormState({ ...formState, rejection_reason: e.target.value })}
            />

            <Textarea
              label="Citation / Legal Notes"
              placeholder="Internal notes or required attribution text..."
              variant="bordered"
              minRows={3}
              value={formState.citation || ""}
              onChange={(e) => setFormState({ ...formState, citation: e.target.value })}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="GitHub URL"
                placeholder="https://github.com/..."
                variant="bordered"
                startContent={<FaGithub className="text-slate-400" size={13} />}
                value={formState.links?.github || ""}
                onChange={(e) => setLink("github", e.target.value)}
              />
              <Input
                label="Homepage"
                placeholder="https://example.com"
                variant="bordered"
                startContent={<FaGlobe className="text-slate-400" size={12} />}
                value={formState.links?.homepage || ""}
                onChange={(e) => setLink("homepage", e.target.value)}
              />
            </div>
          </ModalBody>

          <ModalFooter>
            <Button variant="flat" onPress={onCreateClose}>
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={() => handleSave()}
              isLoading={saveMutation.isPending}
            >
              Register Entity
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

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
                onSelectionChange={(keys) =>
                  setFormState({ ...formState, category: Array.from(keys)[0] as string })
                }
              >
                <SelectItem key="package">Backend Package</SelectItem>
                <SelectItem key="api">External API</SelectItem>
                <SelectItem key="system">System Tool</SelectItem>
                <SelectItem key="static">Frontend Package</SelectItem>
              </Select>

              <Select
                label="Audit Status"
                variant="bordered"
                selectedKeys={new Set(formState.status ? [formState.status] : [])}
                onSelectionChange={(keys) =>
                  setFormState({ ...formState, status: Array.from(keys)[0] as string })
                }
              >
                <SelectItem key="native" startContent={<FaCheckCircle className="text-success" />}>
                  Native / Built-in
                </SelectItem>
                <SelectItem key="approved" startContent={<FaCheckCircle className="text-primary" />}>
                  Approved
                </SelectItem>
                <SelectItem key="pending" startContent={<FaExclamationCircle className="text-warning" />}>
                  Pending Review
                </SelectItem>
                <SelectItem key="rejected" startContent={<FaShieldAlt className="text-danger" />}>
                  Rejected
                </SelectItem>
              </Select>
            </div>

            <Input
              label="License"
              placeholder="e.g. MIT, Apache-2.0, Proprietary"
              variant="bordered"
              value={formState.license || ""}
              onChange={(e) => setFormState({ ...formState, license: e.target.value })}
            />

            <Textarea
              label="Rejection Reason"
              placeholder="Explain why this dependency is blocked..."
              variant="bordered"
              minRows={2}
              value={formState.rejection_reason || ""}
              onChange={(e) => setFormState({ ...formState, rejection_reason: e.target.value })}
            />

            <Textarea
              label="Citation / Attribution / Legal Notes"
              placeholder="Internal notes or required attribution text..."
              variant="bordered"
              minRows={3}
              value={formState.citation || ""}
              onChange={(e) => setFormState({ ...formState, citation: e.target.value })}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="GitHub URL"
                placeholder="https://github.com/..."
                variant="bordered"
                startContent={<FaGithub className="text-slate-400" size={13} />}
                value={formState.links?.github || ""}
                onChange={(e) => setLink("github", e.target.value)}
              />
              <Input
                label="Homepage"
                placeholder="https://example.com"
                variant="bordered"
                startContent={<FaGlobe className="text-slate-400" size={12} />}
                value={formState.links?.homepage || ""}
                onChange={(e) => setLink("homepage", e.target.value)}
              />
            </div>
          </ModalBody>

          <ModalFooter>
            <Button variant="flat" onPress={onEditClose}>
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={() => handleSave(selectedDep?.id)}
              isLoading={saveMutation.isPending}
            >
              Save Changes
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <DependencyLogsModal
        isOpen={isLogsOpen}
        onClose={onLogsClose}
        dependency={logsDep}
        page={logsPage}
        setPage={setLogsPage}
      />
    </div>
  );
}
