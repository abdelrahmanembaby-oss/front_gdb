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
  addToast,
  useDisclosure,
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerBody
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { FaHome, FaArrowLeft, FaSave, FaSync, FaInfoCircle, FaTerminal, FaRobot, FaMicrochip, FaDatabase, FaCog, FaSearch, FaMoneyBillWave } from "react-icons/fa";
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

export default function AdminDashboardSettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: publicConfig } = usePublicConfig();
  const { isOpen: isBillingDrawerOpen, onOpen: onBillingDrawerOpen, onOpenChange: onBillingDrawerOpenChange } = useDisclosure();

  const [editingValues, setEditingValues] = useState<Record<string, any>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [activeBillingConfig, setActiveBillingConfig] = useState<SystemConfig | null>(null);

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
    const isInfra = config.key.includes("infra_components");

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

  const renderValueInput = (config: SystemConfig) => {
    if (config.key === "billing.pricing_rates" || config.key === "billing.infra_components") return renderBillingPricing(config);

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
                    className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
                  >
                    Back to Dashboard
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
              const isInfra = config.key.includes("infra_components");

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
                            </div>
                            <div className="flex items-center gap-2">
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
