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
  useDisclosure,
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerBody
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { FaHome, FaArrowLeft, FaSave, FaSync, FaInfoCircle, FaTerminal, FaRobot, FaMicrochip, FaDatabase, FaPlus, FaTrash, FaCog, FaSearch, FaMoneyBillWave } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { usePublicConfig } from "../../hooks/usePublicConfig";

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

export default function AdminDashboardSettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: publicConfig } = usePublicConfig();
  const { isOpen: isAddModalOpen, onOpen: onAddModalOpen, onOpenChange: onAddModalOpenChange } = useDisclosure();
  const { isOpen: isDrawerOpen, onOpen: onDrawerOpen, onOpenChange: onDrawerOpenChange } = useDisclosure();
  const { isOpen: isBillingDrawerOpen, onOpen: onBillingDrawerOpen, onOpenChange: onBillingDrawerOpenChange } = useDisclosure();
  
  const [editingValues, setEditingValues] = useState<Record<string, any>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [activeBillingConfig, setActiveBillingConfig] = useState<SystemConfig | null>(null);
  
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
      const res = await api.get("/admin/configs");
      return res.data;
    },
  });

  const filteredConfigs = useMemo(() => {
    if (!configs) return [];
    if (!searchTerm.trim()) return configs;
    const s = searchTerm.toLowerCase();
    return configs.filter(c => 
      c.key.toLowerCase().includes(s) || 
      (c.description || "").toLowerCase().includes(s) ||
      c.category.toLowerCase().includes(s)
    );
  }, [configs, searchTerm]);

  const updateMutation = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: any }) => {
      await api.patch(`/admin/configs/${key}`, { value });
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

  const renderBillingPricing = (config: SystemConfig) => {
    const data = (editingValues[config.key] || config.value) as Record<string, number>;
    const isInfra = config.key.includes("infra_fixed_costs");
    
    return (
      <div className="flex flex-col gap-3">
        <Button 
          variant="flat" 
          color={isInfra ? "primary" : "success"} 
          onPress={() => {
            setActiveBillingConfig(config);
            onBillingDrawerOpen();
          }}
          startContent={<FaMoneyBillWave />}
          className="font-bold w-fit"
        >
          {isInfra ? "Manage Infra Costs" : "Adjust Pricing Rates"} ({Object.keys(data).length} items)
        </Button>
      </div>
    );
  };

  // Specialized Render: AI Model Registry (Option 2: Drawer Management)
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

    const activeCount = models.filter(m => !m.disabled).length;

    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
           <Button 
             variant="flat" 
             color="primary" 
             onPress={onDrawerOpen}
             startContent={<FaCog />}
             className="font-bold"
           >
             Manage Model Registry ({models.length} Models)
           </Button>
           <div className="flex items-center gap-2">
             <Chip size="sm" color="success" variant="flat">{activeCount} Active</Chip>
             <Chip size="sm" color="default" variant="flat">{models.length - activeCount} Disabled</Chip>
           </div>
        </div>

        {/* Side Drawer for Model Management */}
        <Drawer 
          isOpen={isDrawerOpen} 
          onOpenChange={onDrawerOpenChange}
          size="2xl"
          backdrop="blur"
        >
          <DrawerContent>
            {(onClose) => (
              <>
                <DrawerHeader className="border-b border-slate-100 flex items-center justify-between pr-8">
                  <div className="flex items-center gap-2">
                    <FaRobot className="text-blue-500" />
                    <span className="text-xl font-bold">AI Model Registry</span>
                  </div>
                  <Button 
                    size="sm" 
                    color="primary" 
                    startContent={<FaPlus />}
                    onPress={onAddModalOpen}
                  >
                    Register New Model
                  </Button>
                </DrawerHeader>
                <DrawerBody className="p-0 overflow-hidden flex flex-col">
                  <div className="flex-1 overflow-y-auto p-6">
                    <div className="space-y-4">
                      {models.map((model, index) => (
                        <Card key={`${model.value}-${index}`} className="border border-slate-200 shadow-sm overflow-visible">
                          <CardBody className="p-4 flex flex-row items-center gap-4">
                            <div className="flex-1 grid grid-cols-2 gap-4">
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Display Name</span>
                                <Input 
                                  size="sm" 
                                  variant="bordered"
                                  value={model.display} 
                                  onChange={(e) => updateModelField(index, "display", e.target.value)}
                                  className="font-bold"
                                />
                              </div>
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Provider ID</span>
                                <Input 
                                  size="sm" 
                                  variant="flat"
                                  value={model.value} 
                                  onChange={(e) => updateModelField(index, "value", e.target.value)}
                                  className="font-mono text-[11px]"
                                />
                              </div>
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Visibility Role</span>
                                <Select 
                                  size="sm" 
                                  variant="bordered"
                                  selectedKeys={[model.internalOnly ? "internal" : "public"]}
                                  onSelectionChange={(keys) => updateModelField(index, "internalOnly", Array.from(keys)[0] === "internal")}
                                >
                                  <SelectItem key="public">Public (Main Chat)</SelectItem>
                                  <SelectItem key="internal">Internal (Utility Tasks)</SelectItem>
                                </Select>
                              </div>
                              <div className="flex items-center justify-between pt-4">
                                <div className="flex items-center gap-3">
                                  <Switch 
                                    size="sm"
                                    isSelected={!model.disabled}
                                    onValueChange={(val) => updateModelField(index, "disabled", !val)}
                                  />
                                  <span className={`text-[11px] font-bold uppercase ${!model.disabled ? "text-green-600" : "text-slate-400"}`}>
                                    {!model.disabled ? "Online" : "Offline"}
                                  </span>
                                </div>
                                <Button 
                                  isIconOnly 
                                  size="sm" 
                                  color="danger" 
                                  variant="light"
                                  onPress={() => removeModel(index)}
                                >
                                  <FaTrash />
                                </Button>
                              </div>
                            </div>
                          </CardBody>
                        </Card>
                      ))}
                    </div>
                  </div>
                  
                  <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-between items-center shrink-0">
                    <p className="text-xs text-slate-500 italic max-w-sm">
                      Note: Changes here must be saved to the system config to take effect globally.
                    </p>
                    <div className="flex gap-3">
                      <Button variant="bordered" onPress={onClose}>
                        Close Panel
                      </Button>
                      <Button 
                        color="primary" 
                        className="px-8 shadow-md"
                        startContent={<FaSave />}
                        isDisabled={editingValues[config.key] === undefined || updateMutation.isPending}
                        onPress={() => {
                          saveSetting(config.key);
                          onClose();
                        }}
                      >
                        Apply Registry
                      </Button>
                    </div>
                  </div>
                </DrawerBody>
              </>
            )}
          </DrawerContent>
        </Drawer>

        {/* Modal for Adding New Model */}
        <Modal isOpen={isAddModalOpen} onOpenChange={onAddModalOpenChange} placement="center" backdrop="blur" className="z-[200]">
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
    if (config.key === "billing.pricing_rates" || config.key === "billing.infra_fixed_costs") return renderBillingPricing(config);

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
            if (config.key.includes("storage") || config.key.includes("file_upload_size") || config.key.includes("sessions") || config.key.includes("rate") || config.key.includes("tokens") || config.key.includes("chars") || config.key.includes("iterations") || config.key.includes("messages")) {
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
      case 'billing': return <FaMoneyBillWave className="text-green-500" />;
      default: return <FaMicrochip className="text-slate-500" />;
    }
  };

  const categories = useMemo(() => 
    Array.from(new Set(filteredConfigs.map(c => c.category))),
  [filteredConfigs]);

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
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
                    onPress={() => navigate("/admindashboard")}
                    variant="flat"
                    size="sm"
                    className="bg-white shadow-sm border border-slate-200"
                  >
                    Back
                  </Button>
                </div>
                <h1 className="text-4xl font-bold text-slate-800">
                  System Settings
                </h1>
                <p className="text-slate-600">
                  Manage dynamic application configurations and quotas
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Input 
                  placeholder="Search settings..."
                  variant="bordered"
                  className="w-72 bg-white rounded-xl shadow-sm"
                  startContent={<FaSearch className="text-slate-400" />}
                  value={searchTerm}
                  onValueChange={setSearchTerm}
                  isClearable
                />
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
                    {filteredConfigs.filter(c => c.category === category).length} settings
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
                        {filteredConfigs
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

        {/* Billing Drawer */}
        <Drawer 
          isOpen={isBillingDrawerOpen} 
          onOpenChange={onBillingDrawerOpenChange}
          size="xl"
          backdrop="blur"
        >
          <DrawerContent>
            {(onClose) => {
              if (!activeBillingConfig) return null;
              const config = activeBillingConfig;
              const data = (editingValues[config.key] || config.value) as Record<string, number>;
              const isInfra = config.key.includes("infra_fixed_costs");

              const updateVal = (rateKey: string, val: string) => {
                const numVal = parseFloat(val);
                if (!isNaN(numVal)) {
                  handleValueChange(config.key, { ...data, [rateKey]: numVal });
                }
              };

              return (
                <>
                  <DrawerHeader className="border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <FaMoneyBillWave className={isInfra ? "text-blue-500" : "text-green-500"} />
                      <span className="text-xl font-bold">
                        {isInfra ? "Infrastructure Fixed Costs (USD/Month)" : "Billing Pricing Rates (USD/Unit)"}
                      </span>
                    </div>
                  </DrawerHeader>
                  <DrawerBody className="space-y-6 py-6">
                    <p className="text-sm text-slate-500 bg-blue-50 p-4 rounded-xl border border-blue-100">
                      {isInfra 
                        ? "Set the total monthly cost for your core infrastructure. These values are divided by active users for cost attribution."
                        : "Set canonical unit rates for consumption. These values are used platform-wide for cost estimation and reporting."
                      }
                    </p>
                    
                    <div className="grid grid-cols-1 gap-4">
                      {Object.entries(data).map(([rateKey, value]) => (
                        <Card key={rateKey} className="border border-slate-200 shadow-none">
                          <CardBody className="p-4 flex flex-row items-center justify-between gap-4">
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-slate-400 uppercase leading-none mb-1">{rateKey.replace(/_/g, ' ')}</span>
                              <span className="text-[10px] font-bold text-[#2C798C] uppercase">
                                {publicConfig?.resource_units?.[rateKey] || "per unit"}
                              </span>
                            </div>                            <div className="flex items-center gap-2">
                              <span className="text-slate-400 font-bold">$</span>
                              <Input 
                                size="sm" 
                                type="number"
                                step="0.00001"
                                variant="bordered"
                                value={String(value)} 
                                onChange={(e) => updateVal(rateKey, e.target.value)}
                                className="w-32 font-bold"
                              />
                            </div>
                          </CardBody>
                        </Card>
                      ))}
                    </div>
                  </DrawerBody>
                  <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
                    <Button variant="bordered" onPress={onClose}>Cancel</Button>
                    <Button 
                      color={isInfra ? "primary" : "success"} 
                      className="px-8 shadow-md font-bold"
                      startContent={<FaSave />}
                      isDisabled={editingValues[config.key] === undefined || updateMutation.isPending}
                      onPress={() => {
                        saveSetting(config.key);
                        onClose();
                      }}
                    >
                      Save All {isInfra ? "Costs" : "Rates"}
                    </Button>
                  </div>
                </>
              );
            }}
          </DrawerContent>
        </Drawer>
      </div>
    </div>
  );
}
