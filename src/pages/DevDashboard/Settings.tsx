import { 
  Button, 
  Card, 
  CardBody, 
  Input, 
  Skeleton, 
  Chip,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Tooltip,
  addToast,
  Select,
  SelectItem,
  Switch,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaHome, FaArrowLeft, FaSave, FaSync, FaInfoCircle, FaTerminal, FaRobot, FaMicrochip, FaDatabase, FaPlus, FaTrash } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";

interface SystemConfig {
  key: string;
  value: any;
  category: string;
  description?: string;
  updated_at: string;
}

interface LLMModelEntry {
  value: string;
  display: string;
  disabled: boolean;
  internalOnly: boolean;
  isLocal?: boolean;
}

export default function DevDashboardSettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const [editingValues, setEditingValues] = useState<Record<string, any>>({});
  
  // New Model State for Modal
  const [newModel, setNewModel] = useState<Partial<LLMModelEntry>>({
    display: "",
    value: "",
    internalOnly: false,
    disabled: false
  });

  const { data: configs, isLoading, isFetching } = useQuery<SystemConfig[]>({
    queryKey: ["admin-configs"],
    queryFn: async () => {
      const res = await api.get("/dev/admin/configs");
      return res.data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: any }) => {
      await api.patch(`/dev/admin/configs/${key}`, { value });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-configs"] });
      addToast({
        title: "Success",
        description: "Settings updated successfully",
        color: "success"
      });
    },
    onError: (error: any) => {
      addToast({
        title: "Update failed",
        description: error.response?.data?.detail || "Something went wrong",
        color: "danger"
      });
    }
  });

  const handleValueChange = (key: string, value: any) => {
    setEditingValues(prev => ({ ...prev, [key]: value }));
  };

  const saveSetting = (key: string) => {
    const value = editingValues[key];
    if (value === undefined) return;
    updateMutation.mutate({ key, value });
  };

  // Specialized Render: AI Model Registry
  const renderModelRegistry = (config: SystemConfig) => {
    const models = (editingValues[config.key] || config.value) as LLMModelEntry[];
    
    const updateModelField = (index: number, field: keyof LLMModelEntry, val: any) => {
      const updatedModels = [...models];
      updatedModels[index] = { ...updatedModels[index], [field]: val };
      handleValueChange(config.key, updatedModels);
    };

    const handleAddFromModal = (onClose: () => void) => {
      if (!newModel.display || !newModel.value) {
        addToast({ title: "Validation Error", description: "Name and ID are required", color: "danger" });
        return;
      }
      handleValueChange(config.key, [...models, { ...newModel, disabled: false } as LLMModelEntry]);
      setNewModel({ display: "", value: "", internalOnly: false });
      onClose();
    };

    const removeModel = (index: number) => {
      const updatedModels = models.filter((_, i) => i !== index);
      handleValueChange(config.key, updatedModels);
    };

    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center mb-2">
          <p className="text-xs text-slate-400 italic">Manage models available for the platform</p>
          <Button 
            size="sm" 
            variant="solid" 
            color="primary" 
            startContent={<FaPlus />}
            onPress={onOpen}
          >
            Add New Model
          </Button>
        </div>

        <Table 
          size="md" 
          aria-label="LLM Model Registry"
          classNames={{
            th: "bg-slate-100 text-slate-700",
            td: "py-3"
          }}
        >
          <TableHeader>
            <TableColumn width={300}>MODEL INFO (NAME & ID)</TableColumn>
            <TableColumn width={200}>VISIBILITY</TableColumn>
            <TableColumn width={120}>STATUS</TableColumn>
            <TableColumn width={50}>ACTION</TableColumn>
          </TableHeader>
          <TableBody>
            {models.map((model, index) => (
              <TableRow key={`${model.value}-${index}`}>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <Input 
                      size="sm" 
                      variant="bordered"
                      value={model.display} 
                      onChange={(e) => updateModelField(index, "display", e.target.value)}
                      classNames={{ input: "font-bold" }}
                    />
                    <Input 
                      size="sm" 
                      variant="flat"
                      value={model.value} 
                      onChange={(e) => updateModelField(index, "value", e.target.value)}
                      classNames={{ input: "font-mono text-[10px] text-slate-500" }}
                    />
                  </div>
                </TableCell>
                <TableCell>
                  <Select 
                    size="sm" 
                    variant="bordered"
                    selectedKeys={[model.internalOnly ? "internal" : "public"]}
                    onSelectionChange={(keys) => updateModelField(index, "internalOnly", Array.from(keys)[0] === "internal")}
                  >
                    <SelectItem key="public" textValue="Public (Chat)">Public (Chat)</SelectItem>
                    <SelectItem key="internal" textValue="Internal (Utility)">Internal (Utility)</SelectItem>
                  </Select>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col items-center gap-1">
                    <Switch 
                      size="sm"
                      isSelected={!model.disabled}
                      onValueChange={(val) => updateModelField(index, "disabled", !val)}
                    />
                    <span className="text-[10px] text-slate-400 font-bold uppercase">
                      {!model.disabled ? "Active" : "Off"}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <Button 
                    isIconOnly 
                    size="sm" 
                    color="danger" 
                    variant="flat"
                    onPress={() => removeModel(index)}
                  >
                    <FaTrash />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {/* Modal for Adding New Model */}
        <Modal isOpen={isOpen} onOpenChange={onOpenChange} placement="center" backdrop="blur">
          <ModalContent>
            {(onClose) => (
              <>
                <ModalHeader className="flex flex-col gap-1">Register New LLM</ModalHeader>
                <ModalBody className="space-y-4">
                  <Input
                    label="Display Name"
                    placeholder="e.g. GPT 4.5 Turbo"
                    variant="bordered"
                    value={newModel.display}
                    onValueChange={(v) => setNewModel(prev => ({ ...prev, display: v }))}
                  />
                  <Input
                    label="Internal Value (ID)"
                    placeholder="e.g. openai:gpt-4.5-turbo"
                    variant="bordered"
                    description="Format: provider:model-id"
                    value={newModel.value}
                    onValueChange={(v) => setNewModel(prev => ({ ...prev, value: v }))}
                  />
                  <Select 
                    label="Visibility"
                    variant="bordered"
                    selectedKeys={[newModel.internalOnly ? "internal" : "public"]}
                    onSelectionChange={(keys) => setNewModel(prev => ({ ...prev, internalOnly: Array.from(keys)[0] === "internal" }))}
                  >
                    <SelectItem key="public">Public (Main Agent)</SelectItem>
                    <SelectItem key="internal">Internal (Utility Tasks)</SelectItem>
                  </Select>
                </ModalBody>
                <ModalFooter>
                  <Button color="danger" variant="light" onPress={onClose}>
                    Cancel
                  </Button>
                  <Button color="primary" onPress={() => handleAddFromModal(onClose)}>
                    Add to Registry
                  </Button>
                </ModalFooter>
              </>
            )}
          </ModalContent>
        </Modal>

        <div className="flex justify-end gap-3 pt-2">
          {editingValues[config.key] && (
            <Button size="sm" variant="bordered" onPress={() => setEditingValues(prev => {
              const next = { ...prev };
              delete next[config.key];
              return next;
            })}>
              Reset
            </Button>
          )}
          <Button 
            size="md" 
            color="primary" 
            className="px-8 shadow-md"
            startContent={<FaSave />}
            isDisabled={editingValues[config.key] === undefined || updateMutation.isPending}
            onPress={() => saveSetting(config.key)}
          >
            Save Registry Changes
          </Button>
        </div>
      </div>
    );
  };

  // Specialized Render: Default Model Selector
  const renderModelSelector = (config: SystemConfig) => {
    const registry = configs?.find(c => c.key === "ai.supported_models")?.value as LLMModelEntry[] || [];
    const currentValue = editingValues[config.key] || config.value;

    return (
      <div className="flex items-center gap-2">
        <Select 
          size="sm"
          className="max-w-xs"
          variant="bordered"
          selectedKeys={[currentValue]}
          onSelectionChange={(keys) => handleValueChange(config.key, Array.from(keys)[0])}
        >
          {registry.map((m) => (
            <SelectItem key={m.value} textValue={m.display}>
              {m.display} ({(m.value.split(":")[0] || "unknown").toUpperCase()})
            </SelectItem>
          ))}
        </Select>
        <Button
          isIconOnly
          size="sm"
          color="primary"
          variant="flat"
          isDisabled={editingValues[config.key] === undefined || updateMutation.isPending}
          onPress={() => saveSetting(config.key)}
        >
          <FaSave />
        </Button>
      </div>
    );
  };

  const renderValueInput = (config: SystemConfig) => {
    if (config.key === "ai.supported_models") return renderModelRegistry(config);
    if (config.key === "ai.default_model" || config.key === "ai.utility_model") return renderModelSelector(config);

    const currentValue = editingValues[config.key] !== undefined 
      ? editingValues[config.key] 
      : config.value;
    
    const displayValue = typeof currentValue === 'object' 
      ? JSON.stringify(currentValue) 
      : String(currentValue);

    return (
      <div className="flex items-center gap-2">
        <Input
          size="sm"
          variant="bordered"
          value={displayValue}
          onChange={(e) => {
            let val: any = e.target.value;
            // Auto-cast numbers for known numeric settings
            if (config.key.includes("storage") || config.key.includes("sessions") || config.key.includes("rate")) {
               if (!isNaN(Number(val)) && val.trim() !== "") val = Number(val);
            }
            handleValueChange(config.key, val);
          }}
          className="max-w-xs font-mono text-xs"
          placeholder="Enter value..."
        />
        <Button
          isIconOnly
          size="sm"
          color="primary"
          variant="flat"
          isDisabled={editingValues[config.key] === undefined || updateMutation.isPending}
          onPress={() => saveSetting(config.key)}
        >
          <FaSave />
        </Button>
      </div>
    );
  };

  const getCategoryIcon = (category: string) => {
    switch(category) {
      case 'ai': return <FaRobot className="text-blue-500" />;
      case 'quota': return <FaDatabase className="text-orange-500" />;
      case 'rate_limits': return <FaTerminal className="text-purple-500" />;
      default: return <FaMicrochip className="text-slate-500" />;
    }
  };

  const categories = configs ? Array.from(new Set(configs.map(c => c.category))) : [];

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Button
                startContent={<FaHome />}
                onPress={() => navigate("/")}
                variant="flat"
                size="sm"
              >
                Home
              </Button>
              <Button
                startContent={<FaArrowLeft />}
                onPress={() => navigate("/devdashboard")}
                variant="flat"
                size="sm"
                className="bg-white shadow-sm border border-slate-200"
              >
                Back
              </Button>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-4xl font-bold text-slate-800 mb-2">
                  System Settings
                </h1>
                <p className="text-slate-600">
                  Manage dynamic application configurations and quotas
                </p>
              </div>
              <Button
                startContent={<FaSync className={isFetching ? "animate-spin" : ""} />}
                onPress={() => queryClient.invalidateQueries({ queryKey: ["admin-configs"] })}
                variant="bordered"
                size="md"
                className="bg-white"
              >
                Refresh
              </Button>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-60 w-full rounded-lg" />
          </div>
        ) : (
          <div className="space-y-12">
            {categories.sort((a, b) => a === 'ai' ? -1 : 1).map(category => (
              <div key={category} className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white rounded-lg shadow-sm border border-slate-200">
                    {getCategoryIcon(category)}
                  </div>
                  <h2 className="text-xl font-bold text-slate-700 capitalize">
                    {category.replace("_", " ")}
                  </h2>
                  <Chip size="sm" variant="flat" color="secondary">
                    {configs?.filter(c => c.category === category).length} settings
                  </Chip>
                </div>

                <Card className="shadow-sm border border-slate-200 overflow-hidden">
                  <CardBody className="p-0">
                    <Table 
                      aria-label={`Settings for ${category}`}
                      classNames={{
                        wrapper: "shadow-none border-none",
                        th: "bg-slate-50 text-slate-600 font-bold py-4",
                        td: "py-4 border-b border-slate-100 last:border-none"
                      }}
                    >
                      <TableHeader>
                        <TableColumn width="20%">SETTING KEY</TableColumn>
                        <TableColumn width="55%">VALUE</TableColumn>
                        <TableColumn width="25%">DESCRIPTION</TableColumn>
                      </TableHeader>
                      <TableBody>
                        {(configs || [])
                          .filter(c => c.category === category)
                          .map((config) => (
                            <TableRow key={config.key}>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="font-mono text-xs font-bold text-slate-800">
                                    {config.key}
                                  </span>
                                  {config.updated_at && (
                                    <span className="text-[10px] text-slate-400 mt-1">
                                      Last updated: {new Date(config.updated_at).toLocaleString()}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>
                                {renderValueInput(config)}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-start gap-2 max-w-xs">
                                  <FaInfoCircle className="text-slate-300 mt-0.5 flex-shrink-0" size={12} />
                                  <p className="text-xs text-slate-500 leading-relaxed italic">
                                    {config.description || "No description provided."}
                                  </p>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                      </TableBody>
                    </Table>
                  </CardBody>
                </Card>
              </div>
            ))}
          </div>
        )}

        {/* Global Action Warning */}
        <div className="mt-12 p-6 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-4">
          <div className="bg-amber-100 p-3 rounded-xl">
            <FaTerminal className="text-amber-600" size={24} />
          </div>
          <div>
            <h3 className="font-bold text-amber-800 mb-1">Operational Note</h3>
            <p className="text-amber-700 text-sm leading-relaxed max-w-3xl">
              Changes to system configurations take effect immediately across all workers and API instances. 
              Rate limits and LLM settings are cached for 1 hour but can be force-refreshed by restarting the services.
              Use caution when modifying <strong>quota</strong> settings as they impact active user sessions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
