import {
  Button,
  Card,
  CardBody,
  Input,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Progress,
} from "@heroui/react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { FaArrowLeft, FaFilter, FaHome } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import type {
  PaginatedDevUserResponse,
  LLMUsageRangeReportResponse,
  LLMModelResponse,
  DevUserListItem,
} from "../../types/api.types";

export default function DevUsage() {
  const navigate = useNavigate();

  type RangePayload = {
    start_date: string;
    end_date: string;
    users?: string[];
    models?: string[];
    providers?: string[];
    include_prompts: boolean;
  };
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
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(
    new Set(),
  );
  const [expandedModels, setExpandedModels] = useState<Set<string>>(new Set());

  const [expandedCompany, setExpandedCompany] = useState(true);
  const toggleSet = <T,>(
    setter: React.Dispatch<React.SetStateAction<Set<T>>>,
    value: T,
  ) => {
    setter((prev) => {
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
      const res = await api.get<PaginatedDevUserResponse>("/admin/users", {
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
    // Default system providers
    unique.add("openai");
    unique.add("google");
    unique.add("ollama");
    // Extract from model values (e.g. openai:gpt-4 -> openai)
    modelsData?.forEach((m) => {
      const p = m.value.includes(":") ? m.value.split(":")[0] : null;
      if (p) unique.add(p);
    });
    return ["all", ...Array.from(unique)];
  }, [modelsData]);

  // Filtered Models based on Provider
  const filteredModels = useMemo(() => {
    if (!modelsData) return [];
    if (selectedProvider === "all") return modelsData;
    return modelsData.filter((m) => {
      const p = m.value.includes(":") ? m.value.split(":")[0] : null;
      return p === selectedProvider;
    });
  }, [modelsData, selectedProvider]);
  // Report Query
  const getRangePayload = () => ({
    start_date: `${startDate}T00:00:00.000Z`,
    end_date: `${endDate}T23:59:59.999Z`,
    users: selectedUser === "all" ? undefined : [selectedUser],
    models:
      selectedModel === "all" ? undefined : [selectedModel.replace(/^.*:/, "")],
    providers: selectedProvider === "all" ? undefined : [selectedProvider],
    include_prompts: false,
  });
  const [appliedFilters, setAppliedFilters] = useState<RangePayload | null>(
    null,
  );
  const {
    data: reportData,
    isError,
    isFetching,
  } = useQuery({
    queryKey: ["llm-usage-report", appliedFilters],
    queryFn: async () => {
      const res = await api.post<LLMUsageRangeReportResponse>(
        "/admin/llm-usage/range-report",
        appliedFilters as RangePayload,
      );
      return res.data;
    },
    enabled: !!appliedFilters,
    placeholderData: keepPreviousData,
  });

  const companyStats = useMemo(() => {
    if (!reportData?.items) return null;

    return reportData.items.reduce(
      (acc: any, user: any) => {
        acc.cached_tokens += user.cached_tokens ?? 0;
        acc.input_tokens += user.input_tokens ?? 0;
        acc.output_tokens += user.output_tokens ?? 0;
        acc.total_cost_usd += user.total_cost_usd ?? 0;
        return acc;
      },
      {
        cached_tokens: 0,
        input_tokens: 0,
        output_tokens: 0,
        total_cost_usd: 0,
      },
    );
  }, [reportData]);
  // Aggregation Logic
  const aggregatedStats = useMemo(() => {
    if (!reportData?.items) return null;

    const totalCost = reportData.items.reduce(
      (acc, item) => acc + item.total_cost_usd,
      0,
    );
    const totalTokens = reportData.items.reduce(
      (acc, item) => acc + item.total_tokens,
      0,
    );
    const inputTokens = reportData.items.reduce(
      (acc, item) => acc + item.input_tokens,
      0,
    );
    const outputTokens = reportData.items.reduce(
      (acc, item) => acc + item.output_tokens,
      0,
    );

    // Merge By Model
    const byModel: Record<string, number> = {};
    reportData.items.forEach((item) => {
      Object.entries(item.by_model).forEach(([model, cost]) => {
        byModel[model] = (byModel[model] || 0) + cost;
      });
    });

    // Merge By Day
    const byDay: Record<string, { cost: number; tokens: number }> = {};
    reportData.items.forEach((item) => {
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
      userCount: reportData.items.length,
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
                <label className="text-xs font-semibold uppercase text-slate-500">
                  From
                </label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-white"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  To
                </label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-white"
                />
              </div>

              {/* Filters */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  API Provider
                </label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-small text-slate-800 focus:border-primary focus:outline-none"
                  value={selectedProvider}
                  onChange={(e) => {
                    setSelectedProvider(e.target.value);
                    setSelectedModel("all"); // Reset model on provider change
                  }}
                >
                  <option value="all">All Providers</option>
                  {providers
                    .filter((p) => p !== "all")
                    .map((p) => (
                      <option key={p} value={p}>
                        {p ? p.charAt(0).toUpperCase() + p.slice(1) : "Unknown"}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  Model
                </label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-small text-slate-800 focus:border-primary focus:outline-none"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                >
                  <option value="all">All Models</option>
                  {filteredModels.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.display}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  User
                </label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-small text-slate-800 focus:border-primary focus:outline-none"
                  value={selectedUser}
                  onChange={(e) => setSelectedUser(e.target.value)}
                >
                  <option value="all">All Users</option>
                  {usersData?.items.map((u: DevUserListItem) => (
                    <option key={u.id} value={u.id}>
                      {u.first_name} {u.last_name} ({u.email})
                    </option>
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
                  setExpandedUsers(new Set());
                  setExpandedSessions(new Set());
                  setExpandedModels(new Set());
                  setExpandedCompany(true);
                  setAppliedFilters(getRangePayload());
                }}
              >
                Generate Report
              </Button>

              <Button
                variant="flat"
                onPress={async () => {
                  const payload = getRangePayload();

                  const res = await api.post(
                    "/admin/llm-usage/prompt-csv",
                    payload,
                    { responseType: "blob" },
                  );

                  const url = window.URL.createObjectURL(new Blob([res.data]));
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "llm_prompt_usage.csv";
                  a.click();
                  window.URL.revokeURL(url);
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
        {appliedFilters && !aggregatedStats && isFetching && (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-32 w-full rounded-lg" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        )}
        {isFetching && reportData && (
          <div className="mb-4">
            <Progress size="sm" isIndeterminate aria-label="Loading..." />
          </div>
        )}

        {aggregatedStats && (
          <div className="space-y-6 animate-in fade-in duration-500">
            {/* Stats Cards */}

            <div>Charts Area</div>
            <div className="grid grid-cols-1 lg:grid- gap-6">
              {/* Cost by User (Top 10) */}
              <Card className="border border-slate-200 shadow-sm">
                <CardBody className="p-0">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h3 className="font-semibold text-slate-800">
                      Top Users by Cost
                    </h3>
                  </div>
                  <Table aria-label="Cost by user">
                    <TableHeader>
                      <TableColumn>Hierarchy / Name</TableColumn>
                      <TableColumn>Session Date</TableColumn>
                      <TableColumn>Input Cached</TableColumn>
                      <TableColumn>Input Uncached</TableColumn>
                      <TableColumn>Output Tokens</TableColumn>
                      <TableColumn>Total Cost</TableColumn>
                    </TableHeader>
                    <TableBody>
                      {/* COMPANY ROW */}
                      {companyStats && (
                        <TableRow className="bg-slate-100 font-semibold">
                          <TableCell>
                            <button
                              onClick={() => {
                                setExpandedCompany(!expandedCompany);

                                if (expandedCompany) {
                                  setExpandedUsers(new Set());
                                  setExpandedSessions(new Set());
                                  setExpandedModels(new Set());
                                  setExpandedCompany(true);
                                }
                              }}
                            >
                              {expandedCompany ? "▼" : "▶"} Company
                            </button>
                          </TableCell>
                          <TableCell> </TableCell>

                          <TableCell>
                            {companyStats.cached_tokens.toLocaleString()}
                          </TableCell>

                          <TableCell>
                            {(
                              companyStats.input_tokens -
                              companyStats.cached_tokens
                            ).toLocaleString()}
                          </TableCell>

                          <TableCell>
                            {companyStats.output_tokens.toLocaleString()}
                          </TableCell>

                          <TableCell>
                            ${companyStats.total_cost_usd.toFixed(4)}
                          </TableCell>
                        </TableRow>
                      )}

                      {/* USERS */}
                      {expandedCompany &&
                        reportData?.items.map((user) => {
                          const isUserExpanded = expandedUsers.has(
                            user.user_id,
                          );

                          return (
                            <React.Fragment key={`user-${user.user_id}`}>
                              {/* USER ROW */}
                              <TableRow>
                                <TableCell className="pl-4">
                                  <button
                                    onClick={() => {
                                      const isExpanded = expandedUsers.has(
                                        user.user_id,
                                      );

                                      toggleSet(setExpandedUsers, user.user_id);

                                      // If collapsing → clear child states
                                      if (isExpanded) {
                                        setExpandedSessions((prev) => {
                                          const next = new Set(prev);

                                          Object.keys(
                                            user.by_session || {},
                                          ).forEach((sessionId) => {
                                            next.delete(sessionId);
                                          });

                                          return next;
                                        });

                                        setExpandedModels((prev) => {
                                          const next = new Set(prev);

                                          Object.keys(
                                            user.by_session || {},
                                          ).forEach((sessionId) => {
                                            [...next].forEach((key) => {
                                              if (key.startsWith(`${sessionId}-`))
                                                next.delete(key);
                                            });
                                          });

                                          return next;
                                        });
                                      }
                                    }}
                                  >
                                    {isUserExpanded ? "▼" : "▶"}{" "}
                                    {user.user_name ||
                                      user.user_email ||
                                      `User ${user.user_id}`}
                                  </button>
                                </TableCell>
                                <TableCell> </TableCell>
                                <TableCell>
                                  {user.cached_tokens?.toLocaleString() || 0}
                                </TableCell>

                                <TableCell>
                                  {(
                                    (user.input_tokens ?? 0) -
                                    (user.cached_tokens ?? 0)
                                  ).toLocaleString()}
                                </TableCell>

                                <TableCell>
                                  {user.output_tokens?.toLocaleString() || 0}
                                </TableCell>

                                <TableCell>
                                  ${user.total_cost_usd.toFixed(4)}
                                </TableCell>
                              </TableRow>

                              {/* SESSIONS */}
                              {isUserExpanded &&
                                Object.entries(user.by_session || {}).map(
                                  ([sessionId, session]: any) => {
                                    const isSessionExpanded =
                                      expandedSessions.has(sessionId);

                                    return (
                                      <React.Fragment
                                        key={`session-${sessionId}`}
                                      >
                                        {/* SESSION ROW */}
                                        <TableRow>
                                          <TableCell className="pl-8">
                                            <button
                                              onClick={() => {
                                                const isExpanded = expandedSessions.has(sessionId);
                                                toggleSet(
                                                  setExpandedSessions,
                                                  sessionId,
                                                );

                                                if (isExpanded) {
                                                  setExpandedModels((prev) => {
                                                    const next = new Set(prev);

                                                    for (const key of next) {
                                                      if (
                                                        key.startsWith(
                                                          `${sessionId}-`,
                                                        )
                                                      ) {
                                                        next.delete(key);
                                                      }
                                                    }

                                                    return next;
                                                  });
                                                }
                                              }}
                                            >
                                              {isSessionExpanded ? "▼" : "▶"}{" "}
                                              Session {sessionId}
                                            </button>
                                          </TableCell>

                                          {/* SESSION DATE COLUMN */}
                                          <TableCell>
                                            {session.session_start_date
                                              ? new Date(
                                                  session.session_start_date,
                                                ).toLocaleDateString()
                                              : "-"}
                                          </TableCell>

                                          <TableCell>
                                            {session.cached_tokens?.toLocaleString() ||
                                              0}
                                          </TableCell>

                                          <TableCell>
                                            {(
                                              (session.input_tokens ?? 0) -
                                              (session.cached_tokens ?? 0)
                                            ).toLocaleString()}
                                          </TableCell>

                                          <TableCell>
                                            {session.output_tokens?.toLocaleString() ||
                                              0}
                                          </TableCell>

                                          <TableCell>
                                            ${session.total_cost_usd.toFixed(4)}
                                          </TableCell>
                                        </TableRow>
                                        {/* MODELS */}
                                        {isSessionExpanded &&
                                          Object.entries(
                                            session.by_model || {},
                                          ).map(([modelName, model]: any) => {
                                            const modelKey = `${sessionId}-${modelName}`;
                                            const isModelExpanded =
                                              expandedModels.has(modelKey);

                                            return (
                                              <React.Fragment
                                                key={`model-${sessionId}-${modelName}`}
                                              >
                                                {/* MODEL ROW */}
                                                <TableRow>
                                                  <TableCell className="pl-12">
                                                    <button
                                                      onClick={() =>
                                                        toggleSet(
                                                          setExpandedModels,
                                                          modelKey,
                                                        )
                                                      }
                                                    >
                                                      {isModelExpanded
                                                        ? "▼"
                                                        : "▶"}{" "}
                                                      {modelName}
                                                    </button>
                                                  </TableCell>
                                                  <TableCell> </TableCell>
                                                  <TableCell>
                                                    {model.cached_tokens?.toLocaleString() ||
                                                      0}
                                                  </TableCell>

                                                  <TableCell>
                                                    {(
                                                      (model.input_tokens ??
                                                        0) -
                                                      (model.cached_tokens ?? 0)
                                                    ).toLocaleString()}
                                                  </TableCell>

                                                  <TableCell>
                                                    {model.output_tokens?.toLocaleString() ||
                                                      0}
                                                  </TableCell>

                                                  <TableCell>
                                                    $
                                                    {model.total_cost_usd.toFixed(
                                                      4,
                                                    )}
                                                  </TableCell>
                                                </TableRow>

                                                {/* PROMPTS */}
                                                {isModelExpanded &&
                                                  model.prompts?.map(
                                                    (prompt: any, promptIndex: number) => (
                                                      <TableRow
                                                        key={`prompt-${sessionId}-${modelName}-${promptIndex}`}
                                                      >
                                                        <TableCell className="pl-16 text-xs text-slate-600">
                                                          {prompt.prompt}
                                                        </TableCell>
                                                        <TableCell> </TableCell>
                                                        <TableCell>
                                                          {prompt.cached_tokens?.toLocaleString() ||
                                                            0}
                                                        </TableCell>

                                                        <TableCell>
                                                          {(
                                                            (prompt.input_tokens ??
                                                              0) -
                                                            (prompt.cached_tokens ??
                                                              0)
                                                          ).toLocaleString()}
                                                        </TableCell>

                                                        <TableCell>
                                                          {prompt.output_tokens?.toLocaleString() ||
                                                            0}
                                                        </TableCell>

                                                        <TableCell>
                                                          $
                                                          {prompt.cost_usd.toFixed(
                                                            6,
                                                          )}
                                                        </TableCell>
                                                      </TableRow>
                                                    ),
                                                  )}
                                              </React.Fragment>
                                            );
                                          })}
                                      </React.Fragment>
                                    );
                                  },
                                )}
                            </React.Fragment>
                          );
                        })}
                    </TableBody>
                  </Table>
                </CardBody>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
