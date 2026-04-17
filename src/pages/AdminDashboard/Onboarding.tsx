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
  Tooltip,
  useDisclosure,
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { 
  FaSearch, 
  FaHome, 
  FaArrowLeft,
  FaUserCheck,
  FaClock,
  FaGlobe,
  FaLink,
  FaCopy,
  FaFileUpload,
  FaTrash,
  FaEraser,
  FaFileDownload
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { addToast } from "@heroui/react";
import { ConfirmationModal } from "../../components/ConfirmationModal";

interface OnboardingStats {
  total_invites: number;
  total_joined: number;
  onboarding_rate: number;
  region_breakdown: Record<string, number>;
  region_usage: Record<string, number>;
}

interface InviteCode {
  id: string;
  code: string;
  email: string | null;
  name: string | null;
  region: string;
  status: string;
  used_at: string | null;
  created_at: string;
  used_by?: {
    first_name: string;
    last_name: string | null;
    email: string;
  };
}

interface PaginatedInviteesResponse {
  items: InviteCode[];
  total: number;
  page: number;
  page_size: number;
}

export default function Onboarding() {
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [searchQuery, setSearch] = useState("");
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; inviteId: string | null; inviteName: string | null }>({
    isOpen: false,
    inviteId: null,
    inviteName: null,
  });
  const [clearModal, setClearModal] = useState(false);
  const [addModal, setAddModal] = useState(false);
  const [newInvite, setNewInvite] = useState({ 
    name: "", 
    email: "", 
    region: "Asia",
    linkedin_id: "",
    title: "",
    location: ""
  });

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const importModal = useDisclosure();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["onboarding-stats"],
    queryFn: async () => {
      const res = await api.get<OnboardingStats>("/admin/onboarding/stats");
      return res.data;
    },
  });

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.post("/admin/onboarding/import", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      return res.data;
    },
    onSuccess: (data) => {
      addToast({
        title: "Import Successful",
        description: data.message,
        color: "success",
      });
      queryClient.invalidateQueries({ queryKey: ["onboarding-stats"] });
      queryClient.invalidateQueries({ queryKey: ["invitees"] });
      importModal.onClose();
      setImportFile(null);
    },
    onError: (error: any) => {
      addToast({
        title: "Import Failed",
        description: error.response?.data?.detail || "Failed to import leads",
        color: "danger",
      });
    },
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const res = await api.get("/admin/onboarding/export", {
        responseType: 'blob',
      });
      return {
        data: res.data,
        filename: res.headers['content-disposition']?.split('filename=')[1]?.replace(/"/g, '') || 'GriidAi_Invites_Export.xlsx'
      };
    },
    onSuccess: (result) => {
      const url = window.URL.createObjectURL(new Blob([result.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', result.filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      
      addToast({
        title: "Export Successful",
        description: "Invite data has been exported to Excel.",
        color: "success",
      });
    },
    onError: (error: any) => {
      addToast({
        title: "Export Failed",
        description: "Could not generate export file",
        color: "danger",
      });
    }
  });

  const handleImport = () => {
    if (importFile) {
      importMutation.mutate(importFile);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (inviteId: string) => {
      await api.delete(`/admin/onboarding/invite/${inviteId}`);
    },
    onSuccess: () => {
      addToast({ title: "Deleted", description: "Invite removed successfully", color: "success" });
      queryClient.invalidateQueries({ queryKey: ["onboarding-stats"] });
      queryClient.invalidateQueries({ queryKey: ["invitees"] });
      setDeleteModal({ isOpen: false, inviteId: null, inviteName: null });
    },
    onError: (error: any) => {
      addToast({
        title: "Delete Failed",
        description: error.response?.data?.detail || "Could not delete invite",
        color: "danger",
      });
    },
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      await api.delete("/admin/onboarding/clear-pending", {
        params: { region: regionFilter === "all" ? undefined : regionFilter }
      });
    },
    onSuccess: () => {
      addToast({ title: "Success", description: "Pending invites cleared", color: "success" });
      queryClient.invalidateQueries({ queryKey: ["onboarding-stats"] });
      queryClient.invalidateQueries({ queryKey: ["invitees"] });
      setClearModal(false);
    },
    onError: (error: any) => {
      addToast({
        title: "Clear Failed",
        description: error.response?.data?.detail || "Could not clear invites",
        color: "danger",
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post("/admin/onboarding/create", data);
      return res.data;
    },
    onSuccess: (data) => {
      addToast({ title: "Invite Created", description: `Code: ${data.code}`, color: "success" });
      queryClient.invalidateQueries({ queryKey: ["onboarding-stats"] });
      queryClient.invalidateQueries({ queryKey: ["invitees"] });
      setAddModal(false);
      setNewInvite({ 
        name: "", 
        email: "", 
        region: "Asia",
        linkedin_id: "",
        title: "",
        location: ""
      });
      
      // Optionally copy to clipboard
      navigator.clipboard.writeText(data.invite_url);
    },
    onError: (error: any) => {
      addToast({
        title: "Creation Failed",
        description: error.response?.data?.detail || "Could not create invite",
        color: "danger",
      });
    },
  });

  const handleCreate = () => {
    if (newInvite.name && newInvite.region) {
      createMutation.mutate(newInvite);
    }
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: ["invitees", page, pageSize, searchQuery, regionFilter, statusFilter],
    queryFn: async () => {
      const res = await api.get<PaginatedInviteesResponse>("/admin/onboarding/invitees", {
        params: {
          page,
          page_size: pageSize,
          search: searchQuery || undefined,
          region: regionFilter === "all" ? undefined : regionFilter,
          status: statusFilter === "all" ? undefined : statusFilter,
        },
      });
      return res.data;
    },
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    addToast({
      title: "Copied!",
      description: "Link copied to clipboard",
      color: "success",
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
              Failed to Load Onboarding Data
            </h2>
            <p className="text-slate-600">Unable to fetch invitee list</p>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans">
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
                <h1 className="text-4xl font-bold text-slate-800 mb-2 tracking-tight">
                  Onboarding Progress
                </h1>
                <p className="text-slate-600">
                  Track early adopter signups and invite code usage
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                color="primary"
                startContent={<FaUserCheck />}
                onPress={() => setAddModal(true)}
                className="shadow-sm font-bold"
              >
                Add Invite
              </Button>
              <Button
                color="secondary"
                variant="flat"
                startContent={<FaFileDownload />}
                onPress={() => exportMutation.mutate()}
                isLoading={exportMutation.isPending}
                className="bg-white shadow-sm border border-slate-200 text-slate-700 hover:bg-slate-50 transition-all font-bold"
              >
                Export All
              </Button>
              <Button
                color="danger"
                variant="flat"
                startContent={<FaEraser />}
                onPress={() => setClearModal(true)}
                className="bg-white shadow-sm border border-red-200 text-red-500 hover:bg-red-50 transition-all font-bold"
              >
                Clear Pending
              </Button>
              <Button
                color="primary"
                variant="flat"
                startContent={<FaFileUpload />}
                onPress={importModal.onOpen}
                className="bg-white shadow-sm border border-[#2C798C]/20 text-[#2C798C] hover:bg-[#2C798C]/5 transition-all font-bold"
              >
                Import Leads
              </Button>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card className="shadow-sm border-none bg-[#2C798C] text-white">
            <CardBody className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-white/70 text-sm font-semibold uppercase tracking-wider">Total Invites</p>
                  <h3 className="text-3xl font-bold mt-1">{stats?.total_invites || 0}</h3>
                </div>
                <div className="p-2 bg-white/20 rounded-lg">
                  <FaLink className="text-white text-xl" />
                </div>
              </div>
            </CardBody>
          </Card>
          
          <Card className="shadow-sm border-none bg-emerald-600 text-white">
            <CardBody className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-white/70 text-sm font-semibold uppercase tracking-wider">Users Joined</p>
                  <h3 className="text-3xl font-bold mt-1">{stats?.total_joined || 0}</h3>
                </div>
                <div className="p-2 bg-white/20 rounded-lg">
                  <FaUserCheck className="text-white text-xl" />
                </div>
              </div>
            </CardBody>
          </Card>

          <Card className="shadow-sm border-none bg-amber-500 text-white">
            <CardBody className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-white/70 text-sm font-semibold uppercase tracking-wider">Pending</p>
                  <h3 className="text-3xl font-bold mt-1">{(stats?.total_invites || 0) - (stats?.total_joined || 0)}</h3>
                </div>
                <div className="p-2 bg-white/20 rounded-lg">
                  <FaClock className="text-white text-xl" />
                </div>
              </div>
            </CardBody>
          </Card>

          <Card className="shadow-sm border-none bg-indigo-600 text-white">
            <CardBody className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-white/70 text-sm font-semibold uppercase tracking-wider">Conversion Rate</p>
                  <h3 className="text-3xl font-bold mt-1">{stats?.onboarding_rate.toFixed(1) || 0}%</h3>
                </div>
                <div className="p-2 bg-white/20 rounded-lg">
                  <FaGlobe className="text-white text-xl" />
                </div>
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Filters */}
        <Card className="mb-6 shadow-sm border border-slate-200">
          <CardBody className="p-4 flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <Input
                placeholder="Search by name, email or code..."
                value={searchQuery}
                onValueChange={setSearch}
                startContent={<FaSearch className="text-slate-400" />}
                classNames={{
                  input: "text-slate-800",
                  inputWrapper: "border border-slate-300 bg-white",
                }}
              />
            </div>
            <Select
              className="w-full md:w-48"
              placeholder="Region"
              selectedKeys={[regionFilter]}
              onSelectionChange={(keys) => setRegionFilter(Array.from(keys)[0] as string)}
            >
              <SelectItem key="all">All Regions</SelectItem>
              {Object.keys(stats?.region_breakdown || {}).map((r) => (
                <SelectItem key={r}>{r}</SelectItem>
              ))}
            </Select>
            <Select
              className="w-full md:w-48"
              placeholder="Status"
              selectedKeys={[statusFilter]}
              onSelectionChange={(keys) => setStatusFilter(Array.from(keys)[0] as string)}
            >
              <SelectItem key="all">All Status</SelectItem>
              <SelectItem key="pending">Pending</SelectItem>
              <SelectItem key="used">Used</SelectItem>
            </Select>
          </CardBody>
        </Card>

        {/* Invitees Table */}
        <Card className="shadow-sm border border-slate-200">
          <CardBody className="p-0">
            {isLoading ? (
              <div className="flex justify-center items-center p-12">
                <Spinner size="lg" color="primary" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Invitee
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Invite Code
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Region
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Joined As
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data?.items.map((invite) => (
                      <tr key={invite.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4">
                          <div>
                            <div className="font-semibold text-slate-900">
                              {invite.name || "Unknown"}
                            </div>
                            <div className="text-sm text-slate-500">
                              {invite.email}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <code className="bg-slate-100 px-2 py-1 rounded text-xs font-bold text-[#2C798C] uppercase">
                            {invite.code}
                          </code>
                        </td>
                        <td className="px-6 py-4">
                          <Chip size="sm" variant="flat" color="default" className="font-medium">
                            {invite.region}
                          </Chip>
                        </td>
                        <td className="px-6 py-4">
                          <Chip
                            size="sm"
                            color={invite.status === "used" ? "success" : "warning"}
                            variant="flat"
                            className="font-bold"
                          >
                            {invite.status.toUpperCase()}
                          </Chip>
                        </td>
                        <td className="px-6 py-4">
                          {invite.used_by ? (
                            <div>
                              <div className="text-sm font-medium text-slate-800">
                                {invite.used_by.first_name} {invite.used_by.last_name}
                              </div>
                              <div className="text-[11px] text-slate-500 mb-1">
                                {invite.used_by.email}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {invite.used_at ? new Date(invite.used_at).toLocaleString() : ""}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-sm">-</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="light"
                              isIconOnly
                              onPress={() => copyToClipboard(`${window.location.origin}/signup?invite=${invite.code}`)}
                              title="Copy Invite URL"
                            >
                              <FaCopy className="text-slate-400" />
                            </Button>
                            {invite.status === 'pending' ? (
                              <Button
                                size="sm"
                                variant="light"
                                color="danger"
                                isIconOnly
                                onPress={() => setDeleteModal({ 
                                  isOpen: true, 
                                  inviteId: invite.id, 
                                  inviteName: invite.name || invite.email || invite.code 
                                })}
                                title="Delete Invite"
                              >
                                <FaTrash className="text-red-400" />
                              </Button>
                            ) : (
                              <Tooltip content="Cannot delete used invites">
                                <div>
                                  <Button
                                    size="sm"
                                    variant="light"
                                    isIconOnly
                                    isDisabled
                                    className="opacity-20 cursor-not-allowed"
                                  >
                                    <FaTrash className="text-gray-400" />
                                  </Button>
                                </div>
                              </Tooltip>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-8 flex justify-center pb-8">
            <Pagination
              total={totalPages}
              page={page}
              showControls
              color="primary"
              variant="flat"
              classNames={{
                cursor: "bg-[#2C798C] text-white font-semibold",
                wrapper: "gap-2 shadow-none",
                item: "bg-white border border-slate-200 hover:bg-slate-50",
              }}
              onChange={(newPage) => setPage(newPage)}
            />
          </div>
        )}
      </div>

      {/* Manual Add Modal */}
      <Modal isOpen={addModal} onClose={() => setAddModal(false)} size="2xl">
        <ModalContent>
          <ModalHeader>Add Manual Invite</ModalHeader>
          <ModalBody>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Full Name"
                placeholder="e.g. Anthony Sarfo"
                value={newInvite.name}
                onChange={(e) => setNewInvite({ ...newInvite, name: e.target.value })}
                required
                className="md:col-span-2"
              />
              <Input
                label="Email Address (Optional)"
                placeholder="e.g. anthony@example.com"
                value={newInvite.email}
                onChange={(e) => setNewInvite({ ...newInvite, email: e.target.value })}
              />
              <Select
                label="Region"
                selectedKeys={[newInvite.region]}
                onSelectionChange={(keys) => setNewInvite({ ...newInvite, region: Array.from(keys)[0] as string })}
              >
                <SelectItem key="Asia">Asia</SelectItem>
                <SelectItem key="America">America</SelectItem>
                <SelectItem key="Europe">Europe</SelectItem>
                <SelectItem key="Africa+Middle-east">Africa+Middle-east</SelectItem>
                <SelectItem key="Global">Global</SelectItem>
              </Select>
              <Input
                label="LinkedIn ID / URL"
                placeholder="https://linkedin.com/in/..."
                value={newInvite.linkedin_id}
                onChange={(e) => setNewInvite({ ...newInvite, linkedin_id: e.target.value })}
              />
              <Input
                label="Job Title"
                placeholder="e.g. Technical Advisor"
                value={newInvite.title}
                onChange={(e) => setNewInvite({ ...newInvite, title: e.target.value })}
              />
              <Input
                label="Location"
                placeholder="e.g. Tamale, Ghana"
                value={newInvite.location}
                onChange={(e) => setNewInvite({ ...newInvite, location: e.target.value })}
                className="md:col-span-2"
              />
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={() => setAddModal(false)}>Cancel</Button>
            <Button 
              color="primary" 
              onPress={handleCreate} 
              isLoading={createMutation.isPending}
              className="bg-[#2C798C] text-white font-bold"
            >
              Create & Copy Link
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Import Modal */}
      <Modal isOpen={importModal.isOpen} onClose={importModal.onClose}>
        <ModalContent>
          <ModalHeader>Import Leads from Excel</ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-4">
              <p className="text-sm text-slate-500">
                Upload an Excel file with sheets named <b>Asia, America, Europe, Africa+Middle-east</b>. 
                Each sheet should have columns for <b>Name</b> and <b>Email</b>.
              </p>
              
              <div 
                className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center gap-3 transition-all cursor-pointer ${
                  importFile ? 'border-[#2C798C] bg-[#2C798C]/5' : 'border-slate-200 hover:border-slate-300 bg-slate-50'
                }`}
                onClick={() => fileInputRef.current?.click()}
              >
                <input 
                  type="file" 
                  ref={fileInputRef}
                  className="hidden" 
                  accept=".xlsx,.xls"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
                <FaFileUpload className={`text-3xl ${importFile ? 'text-[#2C798C]' : 'text-slate-400'}`} />
                {importFile ? (
                  <div className="text-center">
                    <p className="font-bold text-slate-800">{importFile.name}</p>
                    <p className="text-xs text-slate-500">{(importFile.size / 1024).toFixed(1)} KB</p>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-slate-500">Click to select or drag & drop</p>
                )}
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={importModal.onClose}>Cancel</Button>
            <Button 
              color="primary" 
              onPress={handleImport} 
              isLoading={importMutation.isPending}
              isDisabled={!importFile}
              className="bg-[#2C798C] text-white font-bold"
            >
              Start Import
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmationModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, inviteId: null, inviteName: null })}
        onConfirm={() => deleteModal.inviteId && deleteMutation.mutate(deleteModal.inviteId)}
        title="Delete Invite"
        message="Are you sure you want to delete this invite? This action cannot be undone."
        itemName={deleteModal.inviteName || ""}
        confirmLabel="Delete"
        confirmColor="danger"
        cancelLabel="Cancel"
      />

      {/* Clear All Confirmation */}
      <ConfirmationModal
        isOpen={clearModal}
        onClose={() => setClearModal(false)}
        onConfirm={() => clearMutation.mutate()}
        title="Clear Pending Invites"
        message={`Are you sure you want to clear ALL pending invites${regionFilter !== 'all' ? ` for the ${regionFilter} region` : ''}? This will not affect users who have already joined.`}
        confirmLabel="Clear All"
        confirmColor="danger"
        cancelLabel="Cancel"
      />
    </div>
  );
}
