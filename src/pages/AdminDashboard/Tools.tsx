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
  Textarea,
  Checkbox,
  Pagination,
  Skeleton,
  Chip,
  Tooltip,
  Switch
} from "@heroui/react";
import PythonCodeEditor, { usePythonCodeValidation } from "../../components/PythonCodeEditor";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useRef } from "react";
import { FaArrowLeft, FaEdit, FaHome, FaPlus, FaTrash, FaSync, FaSearch, FaCode, FaDownload, FaUpload } from "react-icons/fa";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../axios/Axios";
import type { PaginatedToolResponse, Tool, ToolCreateRequest } from "../../types/api.types";

const DEFAULT_PAGE_SIZE = 10;

export default function Tools() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [toolType, setToolType] = useState<"tool" | "workflow">("tool");
  const [formType, setFormType] = useState<"tool" | "workflow">("tool");
  const [editingItem, setEditingItem] = useState<Tool | null>(null);
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [functionName, setFunctionName] = useState("main");
  const [code, setCode] = useState("");
  const [isBackground, setIsBackground] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [visibility, setVisibility] = useState<string>("user");
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">("approved");
  
  // Bundle Diff State
  const [diffData, setDiffData] = useState<any>(null);
  const [pendingBundle, setPendingBundle] = useState<any>(null);

  // Search and Pagination from URL
  const page = Number(searchParams.get("page") || "1");
  const pageSize = Number(searchParams.get("page_size") || DEFAULT_PAGE_SIZE);
  const query = searchParams.get("q") || "";
  const [searchInput, setSearchInput] = useState(query);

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
    isOpen: isDiffOpen,
    onOpen: onDiffOpen,
    onClose: onDiffClose,
  } = useDisclosure();

  // Fetch tools or workflow tools based on selection
  const { data: toolsData, isLoading: toolsLoading, isFetching } = useQuery({
    queryKey: ["tools", toolType, page, pageSize, query],
    queryFn: async () => {
      const res = await api.get<PaginatedToolResponse>("/dev/tool", {
        params: { 
          type: toolType,
          page,
          page_size: pageSize,
          q: query || undefined
        },
      });
      return res.data;
    },
    enabled: true,
  });

  const totalPages = useMemo(() => {
    if (!toolsData) return 1;
    return Math.max(1, Math.ceil(toolsData.total / pageSize));
  }, [toolsData, pageSize]);

  const handleSearch = () => {
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) {
      next.set("q", searchInput.trim());
    } else {
      next.delete("q");
    }
    next.set("page", "1");
    setSearchParams(next);
  };

  const handlePageChange = (newPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(newPage));
    setSearchParams(next);
  };

  const createMutation = useMutation({
    mutationFn: async (payload: ToolCreateRequest) => {
      const res = await api.post("/dev/tool", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      onFormClose();
      resetForm();
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: ToolCreateRequest & { id: string }) => {
      const endpoint = `/dev/tool/${payload.id}`;
      const { id, ...body } = payload;
      const res = await api.put(endpoint, body);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      onFormClose();
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const endpoint = `/dev/tool/${id}`;
      await api.delete(endpoint);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      onDeleteClose();
      setEditingItem(null);
    },
  });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const res = await api.get("/dev/tools/export");
      return res.data;
    },
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `griidai-tools-bundle-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      addToast({
        title: "Export Success",
        description: `${data.count} tools exported to bundle.`,
        color: "success"
      });
    }
  });

  const importMutation = useMutation({
    mutationFn: async (bundle: any) => {
      const res = await api.post("/dev/tools/import", bundle);
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["tools"] });
      addToast({
        title: "Import Success",
        description: `Added: ${data.added}, Updated: ${data.updated}. ${data.errors?.length > 0 ? `${data.errors.length} errors.` : ""}`,
        color: data.errors?.length > 0 ? "warning" : "success"
      });
    },
    onError: (err: any) => {
      addToast({
        title: "Import Failed",
        description: err.response?.data?.detail || "Invalid bundle format.",
        color: "danger"
      });
    }
  });

  const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const bundle = JSON.parse(e.target?.result as string);
        setPendingBundle(bundle);
        diffMutation.mutate(bundle);
      } catch (err) {
        addToast({ title: "Parse Error", description: "Invalid JSON file.", color: "danger" });
      }
    };
    reader.readAsText(file);
    event.target.value = ""; // Reset
  };

  const diffMutation = useMutation({
    mutationFn: async (bundle: any) => {
      const res = await api.post("/dev/tools/diff", bundle);
      return res.data;
    },
    onSuccess: (data) => {
      setDiffData(data);
      onDiffOpen();
    },
    onError: (err: any) => {
      addToast({
        title: "Diff Failed",
        description: err.response?.data?.detail || "Could not analyze bundle.",
        color: "danger"
      });
    }
  });

  const confirmImport = () => {
    if (pendingBundle) {
      importMutation.mutate(pendingBundle);
      onDiffClose();
      setPendingBundle(null);
      setDiffData(null);
    }
  };

  const resetForm = () => {
    setModalMode(null);
    setEditingItem(null);
    setName("");
    setDisplayName("");
    setDescription("");
    setFunctionName("main");
    setCode("");
    setIsBackground(false);
    setIsActive(true);
    setVisibility("user");
    setStatus("approved");
  };

  const handleAdd = () => {
    resetForm();
    setFormType(toolType);
    setModalMode("add");
    setIsActive(true);
    onFormOpen();
  };

  const handleEdit = (item: Tool) => {
    setEditingItem(item);
    setName(item.name);
    setDisplayName(item.display_name || "");
    setFormType(item.type);
    setDescription(item.description || "");
    setFunctionName(item.function_name || "main");
    setCode(item.code || "");
    setIsBackground(item.is_background || false);
    setIsActive(item.is_active !== undefined ? item.is_active : true);
    setVisibility(item.visibility || "user");
    setStatus(item.status || "approved");
    setModalMode("edit");
    onFormOpen();
  };

  const handleDelete = (item: Tool) => {
    setEditingItem(item);
    onDeleteOpen();
  };

  // Validation for dynamic tools
  const { hasValidationErrors } = usePythonCodeValidation(
    code,
    {
      isBackground: isBackground,
      functionName: functionName || "main",
      type: formType
    }
  );

  const handleSave = () => {
    if (!name.trim()) return;
    
    // Check validation errors for dynamic tools
    if (hasValidationErrors) {
      addToast({
        title: "Validation Errors",
        description: "Please fix the validation errors before saving.",
        color: "danger"
      });
      return;
    }
    
    const payload: any = {
      name,
      display_name: displayName.trim() || name.trim(),
      type: formType,
      description,
      function_name: functionName,
      code: code || undefined,
      is_background: isBackground,
      is_active: isActive,
      visibility,
      status
    };

    if (modalMode === "edit" && editingItem) {
      updateMutation.mutate({ ...payload, id: editingItem.id });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleConfirmDelete = () => {
    if (editingItem) {
      deleteMutation.mutate(editingItem.id);
    }
  };

  const handleFormClose = () => {
    resetForm();
    onFormClose();
  };

  const items = toolsData?.items || [];
  const isLoading = toolsLoading;

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex flex-col gap-6">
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
                  <h1 className="text-4xl font-bold text-slate-800 mb-2">
                    Developer Dashboard - Tools
                  </h1>
                  <p className="text-slate-600">
                    Manage tools and workflow tools
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileImport}
                  accept=".json"
                  className="hidden"
                />
                
                <Button
                  variant="flat"
                  startContent={<FaUpload />}
                  onPress={() => fileInputRef.current?.click()}
                  isLoading={importMutation.isPending}
                >
                  Import Bundle
                </Button>

                <Button
                  variant="flat"
                  startContent={<FaDownload />}
                  onPress={() => exportMutation.mutate()}
                  isLoading={exportMutation.isPending}
                >
                  Export Bundle
                </Button>

                <Button
                  color="primary"
                  startContent={<FaPlus />}
                  onPress={() => navigate("/admindashboard/generate-tool")}
                >
                  Add Tool
                </Button>
              </div>
            </div>

            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-6 flex flex-col gap-4 md:flex-row md:items-center">
                <Input
                  className="flex-1"
                  label="Search tools"
                  placeholder="Name or display name"
                  value={searchInput}
                  isClearable
                  onClear={() => {
                    setSearchInput("");
                    const next = new URLSearchParams(searchParams);
                    next.delete("q");
                    next.set("page", "1");
                    setSearchParams(next);
                  }}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleSearch();
                    }
                  }}
                />
                <Button
                  color="primary"
                  startContent={<FaSearch />}
                  onPress={handleSearch}
                  size="lg"
                >
                  Search
                </Button>
                {query && (
                  <Button
                    variant="light"
                    onPress={() => {
                      setSearchInput("");
                      const next = new URLSearchParams(searchParams);
                      next.delete("q");
                      next.set("page", "1");
                      setSearchParams(next);
                    }}
                    size="lg"
                  >
                    Clear
                  </Button>
                )}
                <Select
                  label="Tool Type"
                  selectedKeys={[toolType]}
                  onSelectionChange={(keys) => {
                    const selected = Array.from(keys)[0] as string;
                    const nextType = selected as "tool" | "workflow";
                    setToolType(nextType);
                    setFormType(nextType);
                    const next = new URLSearchParams(searchParams);
                    next.set("page", "1");
                    setSearchParams(next);
                    setName("");
                    setDisplayName("");
                    setEditingItem(null);
                    setModalMode(null);
                    onFormClose();
                  }}
                  className="w-[200px]"
                >
                  <SelectItem key="tool">Tools</SelectItem>
                  <SelectItem key="workflow">Workflow Tools</SelectItem>
                </Select>
              </CardBody>
            </Card>
          </div>
        </div>

        {/* Table */}
        <Card className="shadow-sm border border-slate-200">
          <CardBody className="p-0 relative">
            {isFetching && (
              <div className="absolute inset-0 bg-white/60 flex flex-col gap-4 justify-center items-center backdrop-blur-sm rounded-lg z-10">
                {[...Array(3)].map((_, i) => (
                  <Skeleton
                    key={i}
                    className="h-12 w-full rounded-lg max-w-5xl"
                  />
                ))}
              </div>
            )}
            <Table aria-label="Tools table" bottomContent={
              totalPages > 1 ? (
                <div className="flex w-full justify-center p-4">
                  <Pagination
                    isCompact
                    showControls
                    showShadow
                    color="primary"
                    page={page}
                    total={totalPages}
                    onChange={handlePageChange}
                  />
                </div>
              ) : null
            }>
              <TableHeader>
                <TableColumn>NAME</TableColumn>
                <TableColumn>DISPLAY NAME</TableColumn>
                <TableColumn>SOURCE</TableColumn>
                <TableColumn>VISIBILITY</TableColumn>
                <TableColumn>EXECUTION</TableColumn>
                <TableColumn>IS ACTIVE</TableColumn>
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
                      <Chip 
                        size="sm" 
                        variant="flat" 
                        color={item.source === 'codebase' ? 'secondary' : 'primary'}
                        className="font-bold uppercase text-[9px]"
                      >
                        {item.source}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <Chip size="sm" variant="bordered" color={item.visibility === 'user' ? 'success' : 'default'} className="font-bold uppercase text-[9px]">
                        {item.visibility === 'user' ? "Exposed" : "Internal"}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <span className="text-[10px] uppercase font-bold text-slate-500">
                        {item.is_background ? "Background" : "Inline"}
                      </span>
                    </TableCell>
                    <TableCell>
                      {item.is_active ? "Yes" : "No"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Tooltip content="Edit Settings">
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
                        <Tooltip content="Archive Tool">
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
        <Modal isOpen={isFormOpen} onClose={handleFormClose} size="4xl" scrollBehavior="inside">
          <ModalContent>
            <ModalHeader>
              {modalMode === "edit" ? "Edit Tool" : "Add Tool"}
            </ModalHeader>
            <ModalBody className="gap-4 overflow-y-auto max-h-[80vh]">
              <div className="flex gap-4">
                <Input
                  label="Internal Name"
                  placeholder="e.g. my_tool"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  isRequired
                  className="flex-1"
                />
                <Select
                  label="Type"
                  selectedKeys={[formType]}
                  onSelectionChange={(keys) => {
                    const selected = Array.from(keys)[0] as string;
                    setFormType(selected as "tool" | "workflow");
                  }}
                  className="flex-1"
                >
                  <SelectItem key="tool">Tool</SelectItem>
                  <SelectItem key="workflow">Workflow</SelectItem>
                </Select>
              </div>
              
              <div className="flex gap-4">
                <Input
                    label="Display Name"
                    placeholder="e.g. My Tool"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    isRequired
                    className="flex-1"
                />
                <Select
                  label="Visibility"
                  selectedKeys={[visibility]}
                  onSelectionChange={(keys) => {
                    const selected = Array.from(keys)[0] as string;
                    setVisibility(selected);
                  }}
                  className="flex-1"
                >
                  <SelectItem key="user">Exposed to Agent</SelectItem>
                  <SelectItem key="system">Internal Only</SelectItem>
                </Select>
              </div>

              <div className="flex gap-4 items-start">
                  <div className="flex-1 space-y-4">
                    <Input
                        label="Function Name"
                        placeholder="main"
                        value={functionName}
                        onChange={(e) => setFunctionName(e.target.value)}
                        className="w-full"
                    />
                    <div className="flex items-center gap-6 pt-2">
                        <Checkbox isSelected={isBackground} onValueChange={setIsBackground}>
                            Run in Background
                        </Checkbox>
                        <Checkbox isSelected={isActive} onValueChange={setIsActive}>
                            Is Active
                        </Checkbox>
                    </div>
                  </div>
                  {editingItem?.source === 'codebase' && (
                    <div className="flex-1 p-4 bg-blue-50 border border-blue-100 rounded-xl flex gap-3">
                        <FaCode className="text-blue-500 mt-1 shrink-0" size={16} />
                        <div>
                            <p className="text-[11px] font-bold text-blue-800 uppercase tracking-tighter">Codebase Managed</p>
                            <p className="text-[10px] text-blue-600 leading-snug">This tool's implementation is managed in source files. Logic editing is disabled here.</p>
                        </div>
                    </div>
                  )}
              </div>

              <Textarea
                label="Human Description"
                placeholder="What does this tool do? (Visible to users in the platform)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                minRows={2}
              />

              <div className="space-y-2 relative">
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <FaCode className="text-slate-400" /> Python Implementation
                  </h3>
                  {editingItem?.source === 'codebase' && (
                    <div className="absolute inset-0 top-7 bg-slate-900/10 z-20 flex items-center justify-center backdrop-blur-[1px] rounded-lg">
                        <div className="bg-white px-4 py-2 rounded-full shadow-lg border border-slate-200 flex items-center gap-2">
                            <FaCode className="text-slate-400" />
                            <span className="text-xs font-bold text-slate-600">Source Controlled</span>
                        </div>
                    </div>
                  )}
                  <PythonCodeEditor
                      value={code}
                      onChange={setCode}
                      metadata={{
                          isBackground: isBackground,
                          functionName: functionName || "main",
                          type: formType
                      }}
                      height="300px"
                      showFormatButton={editingItem?.source !== 'codebase'}
                      showValidation={editingItem?.source !== 'codebase'}
                  />
              </div>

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
                isDisabled={hasValidationErrors}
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

        {/* Diff Preview Modal */}
        <Modal isOpen={isDiffOpen} onClose={onDiffClose} size="5xl" scrollBehavior="inside">
          <ModalContent>
            <ModalHeader className="flex flex-col gap-1">
              Import Bundle Preview
              <p className="text-sm font-normal text-slate-500">
                Found {diffData?.summary.added} new, {diffData?.summary.updated} modified, and {diffData?.summary.unchanged} identical tools.
              </p>
            </ModalHeader>
            <ModalBody>
              <div className="space-y-6">
                {diffData?.results.filter((r: any) => r.status !== 'identical').map((result: any) => (
                  <div key={result.name} className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className={`px-4 py-2 flex items-center justify-between ${result.status === 'new' ? 'bg-green-50' : 'bg-blue-50'}`}>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-800">{result.name}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${result.status === 'new' ? 'bg-green-200 text-green-800' : 'bg-blue-200 text-blue-800'}`}>
                          {result.status}
                        </span>
                      </div>
                      {result.status === 'new' && (
                         <span className="text-xs text-green-700 font-medium">{result.display_name} • {result.visibility}</span>
                      )}
                    </div>
                    
                    {result.status === 'modified' && (
                      <div className="p-4 space-y-4">
                        {result.changes.map((change: any, idx: number) => (
                          <div key={idx} className="space-y-1">
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{change.field}</span>
                            {change.field === 'code' ? (
                              <pre className="bg-slate-900 text-slate-100 p-3 rounded text-[11px] overflow-x-auto whitespace-pre font-mono leading-relaxed">
                                {change.diff}
                              </pre>
                            ) : (
                              <div className="flex items-center gap-2 text-sm">
                                <span className="line-through text-slate-400 bg-red-50 px-1 rounded">{change.old}</span>
                                <span className="text-slate-400">→</span>
                                <span className="text-green-600 bg-green-50 px-1 font-medium rounded">{change.new}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                
                {diffData?.summary.unchanged > 0 && (
                  <div className="text-center py-4 bg-slate-50 rounded-lg text-slate-500 text-sm italic">
                    + {diffData.summary.unchanged} identical tools will be skipped
                  </div>
                )}
              </div>
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onDiffClose}>
                Cancel
              </Button>
              <Button
                color="primary"
                onPress={confirmImport}
                isLoading={importMutation.isPending}
              >
                Confirm Import
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </div>
    </div>
  );
}

