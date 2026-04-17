import {
  Button,
  Card,
  CardBody,
  Input,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Progress,
  Select,
  SelectItem,
  Chip,
} from "@heroui/react";
import { useState, useMemo } from "react";
import { FaArrowLeft, FaFilter, FaDownload } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";

// Provider detection
const PROVIDER_MODEL_PREFIXES: Record<string, (modelName: string) => boolean> = {
  openai: (m) => m.toLowerCase().startsWith("gpt-") || m.toLowerCase().includes("openai"),
  google: (m) => m.toLowerCase().startsWith("gemini-") || m.toLowerCase().includes("google"),
  anthropic: (m) => m.toLowerCase().startsWith("claude-") || m.toLowerCase().includes("anthropic"),
  meta: (m) => m.toLowerCase().includes("llama"),
  mistral: (m) => m.toLowerCase().includes("mistral"),
};

const PROVIDER_OPTIONS = [
  { key: "all", label: "All Providers" },
  { key: "openai", label: "OpenAI" },
  { key: "google", label: "Google" },
  { key: "anthropic", label: "Anthropic" },
  { key: "meta", label: "Meta" },
  { key: "mistral", label: "Mistral" },
];

// Extract all unique models from raw data
function extractAllModels(rawData: any): string[] {
  if (!rawData?.items) return [];

  const modelSet = new Set<string>();
  for (const user of rawData.items) {
    for (const session of user.sessions ?? []) {
      for (const model of session.models ?? []) {
        modelSet.add(model.model);
      }
    }
  }

  return Array.from(modelSet).sort();
}

// Get models filtered by provider
function getModelsForProvider(allModels: string[], provider: string): { key: string; label: string }[] {
  let filtered = allModels;

  if (provider !== "all") {
    const matchFn = PROVIDER_MODEL_PREFIXES[provider];
    if (matchFn) {
      filtered = allModels.filter(matchFn);
    }
  }

  return [
    { key: "all", label: "All Models" },
    ...filtered.map((m) => ({ key: m, label: m })),
  ];
}

// Sum aggregation helper
function sumFields(arr: any[]) {
  return arr.reduce(
    (acc, item) => ({
      input_tokens: acc.input_tokens + (item.input_tokens ?? 0),
      output_tokens: acc.output_tokens + (item.output_tokens ?? 0),
      cached_tokens: acc.cached_tokens + (item.cached_tokens ?? 0),
      total_tokens: acc.total_tokens + (item.total_tokens ?? 0),
      total_cost_usd: acc.total_cost_usd + (item.total_cost_usd ?? 0),
    }),
    { input_tokens: 0, output_tokens: 0, cached_tokens: 0, total_tokens: 0, total_cost_usd: 0 }
  );
}

// Filter and recalculate hierarchy based on provider/model selection
function filterHierarchy(rawData: any, provider: string, model: string) {
  if (!rawData?.items) return rawData;

  const matchesFilter = (modelName: string) => {
    if (provider !== "all") {
      const matchFn = PROVIDER_MODEL_PREFIXES[provider];
      if (matchFn && !matchFn(modelName)) return false;
    }
    if (model !== "all" && modelName !== model) return false;
    return true;
  };

  const filteredItems = rawData.items
    .map((user: any) => {
      const filteredSessions = (user.sessions ?? [])
        .map((session: any) => {
          const filteredModels = (session.models ?? [])
            .filter((m: any) => matchesFilter(m.model))
            .map((m: any) => ({ ...m })); // Clone to avoid mutation

          if (filteredModels.length === 0) return null;

          const sessionTotals = sumFields(filteredModels);
          return { ...session, models: filteredModels, ...sessionTotals };
        })
        .filter(Boolean);

      if (filteredSessions.length === 0) return null;

      const userTotals = sumFields(filteredSessions);
      return { ...user, sessions: filteredSessions, ...userTotals };
    })
    .filter(Boolean);

  const companyTotals = sumFields(filteredItems);

  return {
    ...rawData,
    items: filteredItems,
    company_totals: companyTotals,
  };
}

export default function DevUsageHierarchyV2() {
  const navigate = useNavigate();

  const [rawData, setRawData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [selectedProvider, setSelectedProvider] = useState<string>("all");
  const [selectedModel, setSelectedModel] = useState<string>("all");

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });

  const [endDate, setEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const [companyExpanded, setCompanyExpanded] = useState(true);
  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(new Set());
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(new Set());
  const [expandedModels, setExpandedModels] = useState<Set<string>>(new Set());

  const toggleSet = (setFn: any, value: string) => {
    setFn((prev: Set<string>) => {
      const next = new Set(prev);
      next.has(value) ? next.delete(value) : next.add(value);
      return next;
    });
  };

  // Extract all models from raw data
  const allModels = useMemo(() => extractAllModels(rawData), [rawData]);

  // Get models filtered by selected provider
  const modelOptions = useMemo(
    () => getModelsForProvider(allModels, selectedProvider),
    [allModels, selectedProvider]
  );

  // Filtered data based on current selections
  const data = useMemo(
    () => filterHierarchy(rawData, selectedProvider, selectedModel),
    [rawData, selectedProvider, selectedModel]
  );

  const handleProviderChange = (providerKey: string) => {
    setSelectedProvider(providerKey);
    setSelectedModel("all"); // Reset model when provider changes
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.post("/admin/llm-usage/hierarchy", {
        start_date: `${startDate}T00:00:00.000Z`,
        end_date: `${endDate}T23:59:59.999Z`,
      });
      setRawData(res.data);
      
      // Reset expansion state
      setCompanyExpanded(true);
      setExpandedUsers(new Set());
      setExpandedSessions(new Set());
      setExpandedModels(new Set());
    } catch (error) {
      console.error("Failed to fetch data:", error);
    } finally {
      setLoading(false);
    }
  };

  const downloadCSV = () => {
    if (!data?.items) return;

    const rows: string[][] = [
      [
        "User ID",
        "User Email",
        "User Name",
        "Session ID",
        "Model",
        "Prompt",
        "Started At",
        "Input Tokens",
        "Cached Tokens",
        "Uncached Tokens",
        "Output Tokens",
        "Total Tokens",
        "Cost (USD)",
      ],
    ];

    for (const user of data.items) {
      for (const session of user.sessions ?? []) {
        for (const model of session.models ?? []) {
          for (const prompt of model.prompts ?? []) {
            const uncached = prompt.input_tokens - prompt.cached_tokens;
            rows.push([
              user.user_id,
              user.user_email || "",
              user.user_name || "",
              session.session_id,
              model.model,
              `"${(prompt.prompt || "").replace(/"/g, '""')}"`,
              prompt.started_at || "",
              String(prompt.input_tokens),
              String(prompt.cached_tokens),
              String(uncached),
              String(prompt.output_tokens),
              String(prompt.total_tokens),
              String(prompt.cost_usd),
            ]);
          }
        }
      }
    }

    const csv = rows.map((row) => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `llm-usage-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filterSummary = () => {
    const parts: string[] = [];
    if (selectedProvider !== "all") {
      const providerLabel = PROVIDER_OPTIONS.find((p) => p.key === selectedProvider)?.label;
      if (providerLabel) parts.push(providerLabel);
    }
    if (selectedModel !== "all") parts.push(selectedModel);
    return parts.length ? parts.join(" → ") : null;
  };

  const formatCost = (cost: number) => `$${cost.toFixed(4)}`;
  const formatNumber = (num: number) => num.toLocaleString();

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button onPress={() => navigate(-1)} startContent={<FaArrowLeft />}>
              Back
            </Button>
            <h1 className="text-2xl font-bold">LLM Usage Hierarchy</h1>
          </div>
          
          {data?.items && (
            <Button
              color="success"
              startContent={<FaDownload />}
              onPress={downloadCSV}
            >
              Export CSV
            </Button>
          )}
        </div>

        {/* FILTERS */}
        <Card>
          <CardBody>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 items-end">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-600">Start Date</label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-600">End Date</label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-600">Provider</label>
                <Select
                  selectedKeys={new Set([selectedProvider])}
                  onSelectionChange={(keys) => {
                    const val = Array.from(keys)[0] as string;
                    if (val) handleProviderChange(val);
                  }}
                  isDisabled={!rawData}
                >
                  {PROVIDER_OPTIONS.map((p) => (
                    <SelectItem key={p.key}>{p.label}</SelectItem>
                  ))}
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-slate-600">Model</label>
                <Select
                  selectedKeys={new Set([selectedModel])}
                  onSelectionChange={(keys) => {
                    const val = Array.from(keys)[0] as string;
                    if (val) setSelectedModel(val);
                  }}
                  isDisabled={!rawData}
                >
                  {modelOptions.map((m) => (
                    <SelectItem key={m.key}>{m.label}</SelectItem>
                  ))}
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-transparent select-none">
                  Action
                </label>
                <Button
                  startContent={<FaFilter />}
                  onPress={fetchData}
                  color="primary"
                  className="w-full"
                  isLoading={loading}
                >
                  Load Data
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>

        {loading && <Progress isIndeterminate size="sm" />}

        {/* DATA SUMMARY */}
        {data?.items && (
          <Card>
            <CardBody>
              <div className="flex items-center justify-between">
                <div className="flex gap-4 flex-wrap">
                  {filterSummary() && (
                    <Chip color="primary" variant="flat">
                      {filterSummary()}
                    </Chip>
                  )}
                  <Chip variant="flat">{data.items.length} users</Chip>
                  <Chip variant="flat">
                    {formatCost(data.company_totals?.total_cost_usd || 0)} total cost
                  </Chip>
                  <Chip variant="flat">
                    {formatNumber(data.company_totals?.total_tokens || 0)} total tokens
                  </Chip>
                </div>
              </div>
            </CardBody>
          </Card>
        )}

        {/* HIERARCHICAL TABLE */}
        {data?.items && (
          <Card>
            <CardBody className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableColumn>NAME</TableColumn>
                  <TableColumn align="end">INPUT</TableColumn>
                  <TableColumn align="end">CACHED</TableColumn>
                  <TableColumn align="end">UNCACHED</TableColumn>
                  <TableColumn align="end">OUTPUT</TableColumn>
                  <TableColumn align="end">TOTAL</TableColumn>
                  <TableColumn align="end">COST</TableColumn>
                </TableHeader>

                <TableBody>
                  {/* COMPANY TOTAL */}
                  {data.company_totals && (
                    <TableRow key="company">
                      <TableCell>
                        <button
                          onClick={() => setCompanyExpanded(!companyExpanded)}
                          className="font-bold text-blue-600 hover:text-blue-800"
                        >
                          {companyExpanded ? "▼" : "▶"} Company Total
                        </button>
                      </TableCell>
                      <TableCell className="font-bold text-right">
                        {formatNumber(data.company_totals.input_tokens)}
                      </TableCell>
                      <TableCell className="font-bold text-right">
                        {formatNumber(data.company_totals.cached_tokens)}
                      </TableCell>
                      <TableCell className="font-bold text-right">
                        {formatNumber(
                          data.company_totals.input_tokens - data.company_totals.cached_tokens
                        )}
                      </TableCell>
                      <TableCell className="font-bold text-right">
                        {formatNumber(data.company_totals.output_tokens)}
                      </TableCell>
                      <TableCell className="font-bold text-right">
                        {formatNumber(data.company_totals.total_tokens)}
                      </TableCell>
                      <TableCell className="font-bold text-right">
                        {formatCost(data.company_totals.total_cost_usd)}
                      </TableCell>
                    </TableRow>
                  )}

                  {/* USERS */}
                  {companyExpanded &&
                    data.items.map((user: any) => {
                      const isUserOpen = expandedUsers.has(user.user_id);
                      const uncachedTokens = user.input_tokens - user.cached_tokens;

                      return (
                        <>
                          {/* USER ROW */}
                          <TableRow key={user.user_id} className="bg-slate-50">
                            <TableCell className="pl-4">
                              <button
                                onClick={() => toggleSet(setExpandedUsers, user.user_id)}
                                className="font-semibold text-slate-700 hover:text-slate-900"
                              >
                                {isUserOpen ? "▼" : "▶"}{" "}
                                {user.user_name || user.user_email || `User ${user.user_id}`}
                              </button>
                            </TableCell>
                            <TableCell className="text-right">{formatNumber(user.input_tokens)}</TableCell>
                            <TableCell className="text-right">{formatNumber(user.cached_tokens)}</TableCell>
                            <TableCell className="text-right">{formatNumber(uncachedTokens)}</TableCell>
                            <TableCell className="text-right">{formatNumber(user.output_tokens)}</TableCell>
                            <TableCell className="text-right">{formatNumber(user.total_tokens)}</TableCell>
                            <TableCell className="text-right">{formatCost(user.total_cost_usd)}</TableCell>
                          </TableRow>

                          {/* SESSIONS */}
                          {isUserOpen &&
                            user.sessions.map((session: any) => {
                              const sessionKey = `${user.user_id}-${session.session_id}`;
                              const isSessionOpen = expandedSessions.has(sessionKey);
                              const sessionUncached = session.input_tokens - session.cached_tokens;

                              return (
                                <>
                                  {/* SESSION ROW */}
                                  <TableRow key={sessionKey} className="bg-blue-50">
                                    <TableCell className="pl-8">
                                      <button
                                        onClick={() => toggleSet(setExpandedSessions, sessionKey)}
                                        className="text-sm font-medium text-blue-700 hover:text-blue-900"
                                      >
                                        {isSessionOpen ? "▼" : "▶"}{" "}
                                        Session: {session.session_id.substring(0, 8)}...
                                        {session.session_start && (
                                          <span className="text-xs text-slate-500 ml-2">
                                            ({new Date(session.session_start).toLocaleString()})
                                          </span>
                                        )}
                                      </button>
                                    </TableCell>
                                    <TableCell className="text-right text-sm">
                                      {formatNumber(session.input_tokens)}
                                    </TableCell>
                                    <TableCell className="text-right text-sm">
                                      {formatNumber(session.cached_tokens)}
                                    </TableCell>
                                    <TableCell className="text-right text-sm">
                                      {formatNumber(sessionUncached)}
                                    </TableCell>
                                    <TableCell className="text-right text-sm">
                                      {formatNumber(session.output_tokens)}
                                    </TableCell>
                                    <TableCell className="text-right text-sm">
                                      {formatNumber(session.total_tokens)}
                                    </TableCell>
                                    <TableCell className="text-right text-sm">
                                      {formatCost(session.total_cost_usd)}
                                    </TableCell>
                                  </TableRow>

                                  {/* MODELS */}
                                  {isSessionOpen &&
                                    session.models.map((model: any) => {
                                      const modelKey = `${sessionKey}-${model.model}`;
                                      const isModelOpen = expandedModels.has(modelKey);
                                      const modelUncached = model.input_tokens - model.cached_tokens;

                                      return (
                                        <>
                                          {/* MODEL ROW */}
                                          <TableRow key={modelKey} className="bg-green-50">
                                            <TableCell className="pl-12">
                                              <button
                                                onClick={() => toggleSet(setExpandedModels, modelKey)}
                                                className="text-sm font-medium text-green-700 hover:text-green-900"
                                              >
                                                {isModelOpen ? "▼" : "▶"} {model.model}
                                                <span className="text-xs text-slate-500 ml-2">
                                                  ({model.prompts?.length || 0} prompts)
                                                </span>
                                              </button>
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                              {formatNumber(model.input_tokens)}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                              {formatNumber(model.cached_tokens)}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                              {formatNumber(modelUncached)}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                              {formatNumber(model.output_tokens)}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                              {formatNumber(model.total_tokens)}
                                            </TableCell>
                                            <TableCell className="text-right text-sm">
                                              {formatCost(model.total_cost_usd)}
                                            </TableCell>
                                          </TableRow>

                                          {/* PROMPTS */}
                                          {isModelOpen &&
                                            model.prompts?.map((p: any, i: number) => {
                                              const promptUncached = p.input_tokens - p.cached_tokens;
                                              return (
                                                <TableRow key={`${modelKey}-${i}`}>
                                                  <TableCell className="pl-16">
                                                    <div className="text-xs text-slate-600 max-w-md">
                                                      <div className="font-mono bg-slate-100 p-2 rounded mb-1">
                                                        {p.prompt?.substring(0, 150)}
                                                        {p.prompt && p.prompt.length > 150 && "..."}
                                                      </div>
                                                      {p.started_at && (
                                                        <div className="text-slate-400">
                                                          {new Date(p.started_at).toLocaleString()}
                                                        </div>
                                                      )}
                                                    </div>
                                                  </TableCell>
                                                  <TableCell className="text-right text-xs">
                                                    {formatNumber(p.input_tokens)}
                                                  </TableCell>
                                                  <TableCell className="text-right text-xs">
                                                    {formatNumber(p.cached_tokens)}
                                                  </TableCell>
                                                  <TableCell className="text-right text-xs">
                                                    {formatNumber(promptUncached)}
                                                  </TableCell>
                                                  <TableCell className="text-right text-xs">
                                                    {formatNumber(p.output_tokens)}
                                                  </TableCell>
                                                  <TableCell className="text-right text-xs">
                                                    {formatNumber(p.total_tokens)}
                                                  </TableCell>
                                                  <TableCell className="text-right text-xs">
                                                    {formatCost(p.cost_usd)}
                                                  </TableCell>
                                                </TableRow>
                                              );
                                            })}
                                        </>
                                      );
                                    })}
                                </>
                              );
                            })}
                        </>
                      );
                    })}
                </TableBody>
              </Table>
            </CardBody>
          </Card>
        )}

        {/* EMPTY STATE */}
        {!loading && !data?.items && (
          <Card>
            <CardBody className="text-center py-12">
              <p className="text-slate-500">Click "Load Data" to fetch usage information</p>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
