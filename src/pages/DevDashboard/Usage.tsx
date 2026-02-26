import {
  Button,
  Card,
  CardBody,
  Input,
  Pagination,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useMemo, useState, useEffect } from "react";
import { FaArrowLeft, FaSearch, FaFilter } from "react-icons/fa";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../axios/Axios";
import type {
  PaginatedDevUserResponse,
  LLMUsageRangeReportResponse,
  LLMUsageRangeReportItem,
  LLMModelResponse,
  DevUserListItem
} from "../../types/api.types";

const MAX_DATE_RANGE_DAYS = 31;

export default function DevUsage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Date State
  const now = new Date();
  const [startDate, setStartDate] = useState(() => {
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - 7);
    return start.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => now.toISOString().slice(0, 10));

  // Filters State
  const [selectedProvider, setSelectedProvider] = useState<string>("all");
  const [selectedModel, setSelectedModel] = useState<string>("all");
  const [selectedUser, setSelectedUser] = useState<string>("all");

  const [isQueryEnabled, setIsQueryEnabled] = useState(false);
  const [expandedUsers, setExpandedUsers] = useState<Set<number>>(new Set());
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(new Set());
  const [sessionPrompts, setSessionPrompts] = useState<Record<string, any[]>>({});

  const toggleSet = <T,>(
    setter: React.Dispatch<React.SetStateAction<Set<T>>>,
    value: T
  ) => {
    setter(prev => {
      const copy = new Set(prev);
      copy.has(value) ? copy.delete(value) : copy.add(value);
      return copy;
    });
  };
  // Fetch Users for Dropdown
  const { data: usersData } = useQuery({
    queryKey: ["dev-users-all"],
    queryFn: async () => {
      // Fetch a large number of users for the dropdown (simplified)
      const res = await api.get<PaginatedDevUserResponse>("/dev/users", {
        params: { page: 1, page_size: 100 },
      });
      return res.data;
    },
  });

  // Fetch Models for Dropdown
  const { data: modelsData } = useQuery({
    queryKey: ["llm-models"],
    queryFn: async () => {
      const res = await api.get<LLMModelResponse[]>("/dev/llm-models");
      return res.data;
    },
  });

  // Unique Providers
  const providers = useMemo(() => {
    const unique = new Set<string>();
    unique.add("openai");
    unique.add("google");
    unique.add("anthropic");
    unique.add("mistral");
    unique.add("meta");
    // Add from models if any
    modelsData?.forEach(m => unique.add(m.provider));
    return ["all", ...Array.from(unique)];
  }, [modelsData]);

  // Filtered Models based on Provider
  const filteredModels = useMemo(() => {
    if (!modelsData) return [];
    if (selectedProvider === "all") return modelsData;
    return modelsData.filter(m => m.provider === selectedProvider);
  }, [modelsData, selectedProvider]);

  // Report Query
  const getRangePayload = () => {
    const startLocal = new Date(`${startDate}T00:00:00`);
    const endLocal = new Date(`${endDate}T00:00:00`);
    endLocal.setDate(endLocal.getDate() + 1);

    return {
      start_date: startLocal.toISOString(),
      end_date: endLocal.toISOString(),
      users: selectedUser === "all" ? undefined : [Number(selectedUser)],
      models: selectedModel === "all" ? undefined : [selectedModel.replace(/^.*:/, "")], // Remove provider prefix if present
      providers: selectedProvider === "all" ? undefined : [selectedProvider],
      include_prompts: false,
    };
  };

  const {
    data: reportData,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["llm-usage-report", startDate, endDate, selectedUser, selectedModel, selectedProvider],
    queryFn: async () => {
      const payload = getRangePayload();
      const res = await api.post<LLMUsageRangeReportResponse>(
        "/dev/llm-usage/range-report",
        payload
      );
      return res.data;
    },
    enabled: isQueryEnabled,
    placeholderData: keepPreviousData,
  });
  const fetchSessionPrompts = async (sessionId: string) => {
    if (sessionPrompts[sessionId]) return;

    const res = await api.post("/dev/llm-usage/session-prompts", {
      ...getRangePayload(),
      session_id: sessionId,
      page: 1,
      page_size: 100,
    });

    setSessionPrompts(prev => ({
      ...prev,
      [sessionId]: res.data.items || [],
    }));
  };
  // Aggregation Logic
  const aggregatedStats = useMemo(() => {
    if (!reportData?.items) return null;

    const totalCost = reportData.items.reduce((acc, item) => acc + item.total_cost_usd, 0);
    const totalTokens = reportData.items.reduce((acc, item) => acc + item.total_tokens, 0);
    const inputTokens = reportData.items.reduce((acc, item) => acc + item.input_tokens, 0);
    const outputTokens = reportData.items.reduce((acc, item) => acc + item.output_tokens, 0);

    // Merge By Model
    const byModel: Record<string, number> = {};
    reportData.items.forEach(item => {
      Object.entries(item.by_model).forEach(([model, cost]) => {
        byModel[model] = (byModel[model] || 0) + cost;
      });
    });

    // Merge By Day
    const byDay: Record<string, { cost: number; tokens: number }> = {};
    reportData.items.forEach(item => {
      Object.entries(item.by_day).forEach(([day, summary]) => {
        if (!byDay[day]) byDay[day] = { cost: 0, tokens: 0 };
        byDay[day].cost += summary.total_cost_usd;
        byDay[day].tokens += summary.total_tokens;
      });
    });

    return {
      totalCost,
      totalTokens,
      inputTokens,
      outputTokens,
      byModel: Object.entries(byModel).sort((a, b) => b[1] - a[1]),
      byDay: Object.entries(byDay).sort((a, b) => a[0].localeCompare(b[0])),
      userCount: reportData.items.length
    };
  }, [reportData]);

  // Validation
  const isDateRangeInvalid = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    return start.getTime() > end.getTime();
  }, [startDate, endDate]);

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <title>Developer Dashboard - Cost Usage</title>
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              startContent={<FaArrowLeft />}
              variant="flat"
              className="bg-white shadow-sm border border-slate-200 hover:border-slate-300"
              onPress={() => navigate("/devdashboard")}
            >
              Back
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-800">Cost Usage</h1>
              <p className="text-slate-600">
                Track LLM usage, costs, and trends across the organization.
              </p>
            </div>
          </div>
        </div>

        {/* Filters Card */}
        <Card className="border border-slate-200 shadow-sm overflow-visible">
          <CardBody className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-end">

              {/* Date Range */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">From</label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-white"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">To</label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-white"
                />
              </div>

              {/* Filters */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">API Provider</label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-small text-slate-800 focus:border-primary focus:outline-none"
                  value={selectedProvider}
                  onChange={(e) => {
                    setSelectedProvider(e.target.value);
                    setSelectedModel("all"); // Reset model on provider change
                  }}
                >
                  <option value="all">All Providers</option>
                  {providers.filter(p => p !== "all").map(p => (
                    <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">Model</label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-small text-slate-800 focus:border-primary focus:outline-none"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                >
                  <option value="all">All Models</option>
                  {filteredModels.map(m => (
                    <option key={m.value} value={m.value}>{m.display}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">User</label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-small text-slate-800 focus:border-primary focus:outline-none"
                  value={selectedUser}
                  onChange={(e) => setSelectedUser(e.target.value)}
                >
                  <option value="all">All Users</option>
                  {usersData?.items.map((u: DevUserListItem) => (
                    <option key={u.id} value={u.id}>{u.first_name} {u.last_name} ({u.email})</option>
                  ))}
                </select>
              </div>

            </div>

            <div className="mt-6 flex justify-end gap-3">
              <Button
                color="primary"
                isDisabled={isDateRangeInvalid}
                startContent={<FaFilter />}
                onPress={() => {
                  setIsQueryEnabled(true);
                  refetch();
                }}
              >
                Generate Report
              </Button>

              <Button
                variant="flat"
                onPress={async () => {
                  const payload = getRangePayload();

                  const res = await api.post(
                    "/dev/llm-usage/prompt-csv",
                    payload,
                    { responseType: "blob" }
                  );

                  const url = window.URL.createObjectURL(new Blob([res.data]));
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "llm_prompt_usage.csv";
                  a.click();
                  window.URL.revokeObjectURL(url);
                }}
              >
                Generate CSV
              </Button>
            </div>
          </CardBody>
        </Card>

        {/* Error Messages */}
        {isDateRangeInvalid && (
          <Card className="border border-red-200 bg-red-50/70 shadow-sm">
            <CardBody className="px-6 py-4 text-red-700">
              Start date must be before end date.
            </CardBody>
          </Card>
        )}

        {/* Report Content */}
        {isQueryEnabled && !aggregatedStats && isFetching && (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-32 w-full rounded-lg" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        )}

        {aggregatedStats && (
          <div className="space-y-6 animate-in fade-in duration-500">

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card className="border border-slate-200 shadow-sm bg-white">
                <CardBody className="p-6">
                  <p className="text-sm font-semibold uppercase text-slate-500">Total Cost</p>
                  <p className="text-3xl font-bold text-emerald-600 mt-2">
                    ${aggregatedStats.totalCost.toFixed(4)}
                  </p>
                </CardBody>
              </Card>
              <Card className="border border-slate-200 shadow-sm bg-white">
                <CardBody className="p-6">
                  <p className="text-sm font-semibold uppercase text-slate-500">Total Tokens</p>
                  <p className="text-3xl font-bold text-blue-600 mt-2">
                    {aggregatedStats.totalTokens.toLocaleString()}
                  </p>
                  <div className="flex gap-2 text-xs text-slate-500 mt-1">
                    <span>In: {(aggregatedStats.inputTokens / 1000).toFixed(1)}k</span>
                    <span>Out: {(aggregatedStats.outputTokens / 1000).toFixed(1)}k</span>
                  </div>
                </CardBody>
              </Card>
              <Card className="border border-slate-200 shadow-sm bg-white">
                <CardBody className="p-6">
                  <p className="text-sm font-semibold uppercase text-slate-500">Active Users</p>
                  <p className="text-3xl font-bold text-slate-700 mt-2">
                    {aggregatedStats.userCount}
                  </p>
                </CardBody>
              </Card>
              <Card className="border border-slate-200 shadow-sm bg-white">
                <CardBody className="p-6">
                  <p className="text-sm font-semibold uppercase text-slate-500">Active Models</p>
                  <p className="text-3xl font-bold text-slate-700 mt-2">
                    {aggregatedStats.byModel.length}
                  </p>
                </CardBody>
              </Card>
            </div>

            {/* Charts Area */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

              {/* Cost by Model */}
              <Card className="border border-slate-200 shadow-sm">
                <CardBody className="p-0">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h3 className="font-semibold text-slate-800">Cost by Model</h3>
                  </div>
                  <Table aria-label="Cost by model">
                    <TableHeader>
                      <TableColumn>Model</TableColumn>
                      <TableColumn>Usage Cost</TableColumn>
                      <TableColumn>%</TableColumn>
                    </TableHeader>
                    <TableBody>
                      {aggregatedStats.byModel.map(([model, cost]) => (
                        <TableRow key={model}>
                          <TableCell className="font-medium text-slate-700">{model}</TableCell>
                          <TableCell>${cost.toFixed(4)}</TableCell>
                          <TableCell>
                            {((cost / aggregatedStats.totalCost) * 100).toFixed(1)}%
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardBody>
              </Card>

              {/* Cost by User (Top 10) */}
              <Card className="border border-slate-200 shadow-sm">
                <CardBody className="p-0">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h3 className="font-semibold text-slate-800">Top Users by Cost</h3>
                  </div>
                  <Table aria-label="Cost by user">
                    <TableHeader>
                      <TableColumn>Hierarchy / Name</TableColumn>
                      <TableColumn>Input Cached</TableColumn>
                      <TableColumn>Input Uncached</TableColumn>
                      <TableColumn>Output Tokens</TableColumn>
                      <TableColumn>Total Cost</TableColumn>
                    </TableHeader>
                    <TableBody>
                      {reportData?.items.map((user) => {
                        const isUserExpanded = expandedUsers.has(user.user_id);

                        return (
                          <>
                            {/* USER ROW */}
                            <TableRow key={`user-${user.user_id}`}>
                              <TableCell>
                                <button onClick={() =>
                                  toggleSet(setExpandedUsers, user.user_id)
                                }>
                                  {isUserExpanded ? "▼" : "▶"} {user.user_name || user.user_email || `User ${user.user_id}`}
                                </button>
                              </TableCell>

                              <TableCell>{user.input_cached_tokens?.toLocaleString() || 0}</TableCell>
                              <TableCell>{user.input_uncached_tokens?.toLocaleString() || 0}</TableCell>
                              <TableCell>{user.output_tokens?.toLocaleString() || 0}</TableCell>
                              <TableCell>${user.total_cost_usd.toFixed(4)}</TableCell>
                            </TableRow>

                            {/* SESSIONS */}
                            {isUserExpanded &&
                              Object.entries(user.by_session || {}).map(([sessionId, session]: any) => {

                                const isSessionExpanded = expandedSessions.has(sessionId);

                                return (
                                  <>
                                    {/* SESSION ROW */}
                                    <TableRow key={`session-${sessionId}`}>
                                      <TableCell className="pl-6">
                                        <button onClick={() =>
                                          toggleSet(setExpandedSessions, sessionId)
                                        }>
                                          {isSessionExpanded ? "▼" : "▶"} Session {sessionId}
                                        </button>
                                      </TableCell>

                                      <TableCell>{session.input_cached_tokens}</TableCell>
                                      <TableCell>{session.input_uncached_tokens}</TableCell>
                                      <TableCell>{session.output_tokens}</TableCell>
                                      <TableCell>${session.total_cost_usd.toFixed(4)}</TableCell>
                                    </TableRow>

                                    {/* MODELS */}
                                    {isSessionExpanded &&
                                      Object.entries(session.by_model || {}).map(([modelName, model]: any) => (
                                        <>
                                          <TableRow key={`model-${sessionId}-${modelName}`}>
                                            <TableCell className="pl-12 font-medium text-purple-600">
                                              {modelName}
                                            </TableCell>

                                            <TableCell>{model.input_cached_tokens}</TableCell>
                                            <TableCell>{model.input_uncached_tokens}</TableCell>
                                            <TableCell>{model.output_tokens}</TableCell>
                                            <TableCell>${model.total_cost_usd.toFixed(4)}</TableCell>
                                          </TableRow>

                                          {model.prompts?.map((prompt: any) => (
                                            <TableRow key={prompt.prompt_truncated}>
                                              <TableCell className="pl-20 text-xs text-slate-600">
                                                {prompt.prompt_truncated}
                                              </TableCell>
                                              <TableCell>{prompt.input_cached_tokens}</TableCell>
                                              <TableCell>{prompt.input_uncached_tokens}</TableCell>
                                              <TableCell>{prompt.output_tokens}</TableCell>
                                              <TableCell>${prompt.cost_usd.toFixed(6)}</TableCell>
                                            </TableRow>
                                          ))}
                                        </>
                                      ))}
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
            </div>

            {/* Daily Trend */}
            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-0">
                <div className="px-6 py-4 border-b border-slate-100">
                  <h3 className="font-semibold text-slate-800">Daily Usage Trend</h3>
                </div>
                <Table aria-label="Daily trend">
                  <TableHeader>
                    <TableColumn>Date</TableColumn>
                    <TableColumn>Tokens</TableColumn>
                    <TableColumn>Cost</TableColumn>
                  </TableHeader>
                  <TableBody>
                    {aggregatedStats.byDay.map(([day, stats]) => (
                      <TableRow key={day}>
                        <TableCell>{day}</TableCell>
                        <TableCell>{stats.tokens.toLocaleString()}</TableCell>
                        <TableCell>${stats.cost.toFixed(4)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardBody>
            </Card>

          </div>
        )}
      </div>
    </div>
  );
}