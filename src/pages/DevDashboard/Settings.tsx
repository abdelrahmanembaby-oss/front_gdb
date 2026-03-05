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
  addToast
} from "@heroui/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaHome, FaArrowLeft, FaSave, FaSync, FaInfoCircle, FaTerminal } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";

interface SystemConfig {
  key: string;
  value: any;
  category: string;
  description?: string;
  updated_at: string;
}

export default function DevDashboardSettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editingValues, setEditingValues] = useState<Record<string, any>>({});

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

  const handleValueChange = (key: string, value: string) => {
    // Attempt to parse as JSON if it looks like a list or object
    let finalValue: any = value;
    if (value.startsWith("[") || value.startsWith("{")) {
      try {
        finalValue = JSON.parse(value);
      } catch (e) {
        // Keep as string if parsing fails
      }
    } else if (!isNaN(Number(value)) && value.trim() !== "") {
      finalValue = Number(value);
    }

    setEditingValues(prev => ({ ...prev, [key]: finalValue }));
  };

  const saveSetting = (key: string) => {
    const value = editingValues[key];
    if (value === undefined) return;
    updateMutation.mutate({ key, value });
  };

  const renderValueInput = (config: SystemConfig) => {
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
          value={displayValue}
          onChange={(e) => handleValueChange(config.key, e.target.value)}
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

  // Group configs by category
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
            {categories.map(category => (
              <div key={category} className="space-y-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-bold text-slate-700 capitalize">
                    {category.replace("_", " ")}
                  </h2>
                  <Chip size="sm" variant="flat" color="secondary">
                    {configs?.filter(c => c.category === category).length} settings
                  </Chip>
                </div>

                <Card className="shadow-sm border border-slate-200">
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
                        <TableColumn width="30%">SETTING KEY</TableColumn>
                        <TableColumn width="40%">VALUE</TableColumn>
                        <TableColumn width="30%">DESCRIPTION</TableColumn>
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
