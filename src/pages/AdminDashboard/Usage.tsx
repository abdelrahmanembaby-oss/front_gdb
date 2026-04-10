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
import React, { useMemo, useState, useEffect, useCallback } from "react";
import { FaArrowLeft, FaFilter, FaHome } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";

import type {
  PaginatedDevUserResponse,
  LLMUsageRangeReportResponse,
  DevUserListItem,
} from "../../types/api.types";

type RangePayload = {
  start_date: string;
  end_date: string;
  users?: string[];
  models?: string[];
  providers?: string[];
  include_prompts: boolean;
};

export default function DevUsage() {
  const navigate = useNavigate();

  // ─── Date State ───
  const now = new Date();
  const [startDate, setStartDate] = useState(() => {
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - 7);
    return start.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => now.toISOString().slice(0, 10));

  // ─── Filter State ───
  const [selectedProvider, setSelectedProvider] = useState<string>("all");
  const [selectedModel, setSelectedModel] = useState<string>("all");
  const [selectedUser, setSelectedUser] = useState<string>("all");

  // ─── Expand State (Changed to single values instead of Sets) ───
  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(new Set());
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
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

  // ─── Validation ───
  const isDateRangeInvalid = useMemo(() => {
    return new Date(startDate).getTime() > new Date(endDate).getTime();
  }, [startDate, endDate]);

  // ─── Users Dropdown ───
  const { data: usersData } = useQuery({
    queryKey: ["dev-users-all"],
    queryFn: async () => {
      const res = await api.get<PaginatedDevUserResponse>("/admin/users", {
        params: { page: 1, page_size: 100 },
      });
      return res.data;
    },
  });

  // ─── Discovery Query ───
  const { data: discoveryData, isFetching: isDiscoveryFetching } = useQuery({
    queryKey: [
      "llm-discovery",
      startDate,
      endDate,
      selectedProvider,
      selectedUser,
    ],
    queryFn: async () => {
      const payload: RangePayload = {
        start_date: `${startDate}T00:00:00.000Z`,
        end_date: `${endDate}T23:59:59.999Z`,
        users: selectedUser === "all" ? undefined : [selectedUser],
        providers: selectedProvider === "all" ? undefined : [selectedProvider],
        include_prompts: false,
      };
      const res = await api.post<LLMUsageRangeReportResponse>(
        "/admin/llm-usage/range-report",
        payload,
      );
      return res.data;
    },
    enabled: !isDateRangeInvalid,
    staleTime: 30_000,
  });

  // ─── Extract unique models from discovery ───
  const availableModels = useMemo(() => {
    if (!discoveryData?.items) return [];
    const modelSet = new Set<string>();
    discoveryData.items.forEach((user) => {
      Object.values(user.by_session || {}).forEach((session: any) => {
        Object.keys(session.models || {}).forEach((m) => modelSet.add(m));
      });
    });
    return Array.from(modelSet).sort();
  }, [discoveryData]);

  // ─── Extract unique providers from discovery ───
  const availableProviders = useMemo(() => {
    const providerSet = new Set<string>();
    availableModels.forEach((model) => {
      if (model.includes(":")) {
        providerSet.add(model.split(":")[0]);
      } else {
        if (/^(gpt|o1|o3|o4)/.test(model)) providerSet.add("openai");
        else if (/^(gemini|palm)/.test(model)) providerSet.add("google");
        else if (/^claude/.test(model)) providerSet.add("anthropic");
        else if (/^(llama|mistral|phi|qwen|deepseek)/.test(model))
          providerSet.add("ollama");
      }
    });
    return Array.from(providerSet).sort();
  }, [availableModels]);

  // ─── Filter models by selected provider ───
  const filteredModels = useMemo(() => {
    if (selectedProvider === "all") return availableModels;
    return availableModels.filter((m) => {
      if (m.includes(":")) return m.split(":")[0] === selectedProvider;
      if (selectedProvider === "openai") return /^(gpt|o1|o3|o4)/.test(m);
      if (selectedProvider === "google") return /^(gemini|palm)/.test(m);
      if (selectedProvider === "anthropic") return /^claude/.test(m);
      if (selectedProvider === "ollama")
        return /^(llama|mistral|phi|qwen|deepseek)/.test(m);
      return false;
    });
  }, [availableModels, selectedProvider]);

  // ─── Reset model selection when anything that affects available models changes ───
  useEffect(() => {
    setSelectedModel("all");
  }, [startDate, endDate, selectedProvider, selectedUser]);

  // ─── Build payload ───
  const buildPayload = useCallback(
    (overrideModel?: string): RangePayload => ({
      start_date: `${startDate}T00:00:00.000Z`,
      end_date: `${endDate}T23:59:59.999Z`,
      users: selectedUser === "all" ? undefined : [selectedUser],
      models:
        (overrideModel ?? selectedModel) === "all"
          ? undefined
          : [overrideModel ?? selectedModel],
      providers: selectedProvider === "all" ? undefined : [selectedProvider],
      include_prompts: false,
    }),
    [startDate, endDate, selectedUser, selectedModel, selectedProvider],
  );

  // ─── Applied Filters ───
  const [appliedFilters, setAppliedFilters] = useState<RangePayload | null>(
    null,
  );
  const isModelAllowed = (modelName: string) => {
    if (!appliedFilters?.models) return true;
    return appliedFilters.models.includes(modelName);
  };

  // ─── Report Query ───
  const {
    data: reportData,
    isError,
    isFetching,
  } = useQuery({
    queryKey: ["llm-usage-report", appliedFilters],
    queryFn: async () => {
      const res = await api.post<LLMUsageRangeReportResponse>(
        "/admin/llm-usage/range-report",
        appliedFilters,
      );
      return res.data;
    },
    enabled: !!appliedFilters,
    placeholderData: keepPreviousData,
  });

  // ─── Company-level totals ───
  const companyStats = useMemo(() => {
    if (!reportData?.items) return null;

    const totals = {
      cached_tokens: 0,
      input_tokens: 0,
      output_tokens: 0,
      total_cost_usd: 0,
    };

    reportData.items.forEach((user) => {
      Object.values(user.by_session || {}).forEach((session: any) => {
        Object.entries(session.models || {}).forEach(
          ([modelName, model]: any) => {
            if (!isModelAllowed(modelName)) return;

            totals.cached_tokens += model.cached_tokens ?? 0;
            totals.input_tokens += model.input_tokens ?? 0;
            totals.output_tokens += model.output_tokens ?? 0;
            totals.total_cost_usd += model.total_cost_usd ?? 0;
          },
        );
      });
    });

    return totals;
  }, [reportData, appliedFilters]);

  // ─── Aggregated stats ───
  const aggregatedStats = useMemo(() => {
    if (!reportData?.items) return null;
    return {
      totalCost: reportData.items.reduce((acc, i) => acc + i.total_cost_usd, 0),
      totalTokens: reportData.items.reduce((acc, i) => acc + i.total_tokens, 0),
      userCount: reportData.items.length,
    };
  }, [reportData]);

  // ─── Handlers ───
  const handleGenerateReport = () => {
    const payload = buildPayload();
    console.log("[DevUsage] Report payload:", JSON.stringify(payload, null, 2));
    setExpandedUsers(new Set());
    setExpandedSession(null);
    setExpandedModels(new Set());
    setExpandedCompany(true);
    setAppliedFilters(payload);
  };

  const handleGenerateCSV = async () => {
    const payload = buildPayload();
    const res = await api.post("/admin/llm-usage/prompt-csv", payload, {
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement("a");
    a.href = url;
    a.download = "llm_prompt_usage.csv";
    a.click();
    window.URL.revokeObjectURL(url);
  };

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

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  API Provider
                  {isDiscoveryFetching && (
                    <span className="ml-1 text-slate-400 normal-case font-normal italic">
                      loading…
                    </span>
                  )}
                </label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-sm text-slate-800 focus:border-primary focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  value={selectedProvider}
                  disabled={isDiscoveryFetching}
                  onChange={(e) => {
                    setSelectedProvider(e.target.value);
                    setSelectedModel("all");
                  }}
                >
                  <option value="all">All Providers</option>
                  {availableProviders.map((p) => (
                    <option key={p} value={p}>
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  Model
                  {isDiscoveryFetching && (
                    <span className="ml-1 text-slate-400 normal-case font-normal italic">
                      loading…
                    </span>
                  )}
                </label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-sm text-slate-800 focus:border-primary focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  value={selectedModel}
                  disabled={isDiscoveryFetching}
                  onChange={(e) => setSelectedModel(e.target.value)}
                >
                  <option value="all">
                    {filteredModels.length === 0 && !isDiscoveryFetching
                      ? "No models in range"
                      : "All Models"}
                  </option>
                  {filteredModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  User
                </label>
                <select
                  className="h-10 px-3 rounded-lg border-2 border-slate-200 bg-slate-50 text-sm text-slate-800 focus:border-primary focus:outline-none"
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
                onPress={handleGenerateReport}
              >
                Generate Report
              </Button>
              <Button variant="flat" onPress={handleGenerateCSV}>
                Generate CSV
              </Button>
            </div>
          </CardBody>
        </Card>

        {/* Validation Error */}
        {isDateRangeInvalid && (
          <Card className="border border-red-200 bg-red-50/70 shadow-sm">
            <CardBody className="px-6 py-4 text-red-700">
              Start date must be before end date.
            </CardBody>
          </Card>
        )}

        {/* Fetch Error */}
        {isError && (
          <Card className="border border-red-200 bg-red-50/70 shadow-sm">
            <CardBody className="px-6 py-4 text-red-700">
              Failed to load report. Please try again.
            </CardBody>
          </Card>
        )}

        {/* Initial Loading Skeleton */}
        {appliedFilters && !aggregatedStats && isFetching && (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-32 w-full rounded-lg" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        )}

        {/* Refetch Progress */}
        {isFetching && reportData && (
          <div className="mb-4">
            <Progress size="sm" isIndeterminate aria-label="Loading..." />
          </div>
        )}

        {/* Report Content */}
        {aggregatedStats && (
          <div className="space-y-6 animate-in fade-in duration-500">
            <div>Charts Area</div>

            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-0">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-800">
                    Top Users by Cost
                  </h3>
                  {appliedFilters?.models && (
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full font-medium">
                      Model: {appliedFilters.models.join(", ")}
                    </span>
                  )}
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
                    {/* COMPANY ROW - Now properly wrapped in fragment */}
                    {companyStats ? (
                      <>
                        <TableRow className="bg-slate-100 font-semibold">
                          <TableCell>
                            <button
                              onClick={() => {
                                if (expandedCompany) {
                                  setExpandedUsers(new Set());
                                  setExpandedSession(null);
                                  setExpandedModels(new Set());
                                }
                                setExpandedCompany(!expandedCompany);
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

                        {/* USER ROWS */}
                        {expandedCompany &&
                          reportData?.items.map((user) => {
                            const isUserExpanded = user.user_id
                              ? expandedUsers.has(user.user_id)
                              : false;

                            return (
                              <React.Fragment key={`user-${user.user_id}`}>
                                <TableRow>
                                  <TableCell className="pl-4">
                                    <button
                                      onClick={() => {
                                        const isExpanded = user.user_id
                                          ? expandedUsers.has(user.user_id)
                                          : false;
                                        if (user.user_id)
                                          toggleSet(
                                            setExpandedUsers,
                                            user.user_id,
                                          );

                                        // Close session and models when collapsing user
                                        if (isExpanded) {
                                          setExpandedSession(null);
                                          setExpandedModels(new Set());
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

                                {/* SESSION ROWS */}
                                {isUserExpanded &&
                                  Object.entries(user.by_session || {}).map(
                                    ([sessionId, session]: any) => {
                                      const sessionKey = `${user.user_id}-${sessionId}`;
                                      const isSessionExpanded =
                                        expandedSession === sessionKey;

                                      return (
                                        <React.Fragment
                                          key={`session-${sessionKey}`}
                                        >
                                          <TableRow>
                                            <TableCell className="pl-8">
                                              <button
                                                onClick={() => {
                                                  // Toggle: if clicking same session, close it; otherwise open new one
                                                  if (isSessionExpanded) {
                                                    setExpandedSession(null);
                                                    setExpandedModels(
                                                      new Set(),
                                                    );
                                                  } else {
                                                    setExpandedSession(
                                                      sessionKey,
                                                    );
                                                    setExpandedModels(
                                                      new Set(),
                                                    ); // Clear models when opening new session
                                                  }
                                                }}
                                              >
                                                {isSessionExpanded ? "▼" : "▶"}{" "}
                                                Session {sessionId}
                                              </button>
                                            </TableCell>
                                            <TableCell>
                                              {session.session_start_date
                                                ? new Date(
                                                    session.session_start_date,
                                                  )
                                                    .toISOString()
                                                    .slice(0, 10)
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
                                              $
                                              {session.total_cost_usd.toFixed(
                                                4,
                                              )}
                                            </TableCell>
                                          </TableRow>

                                          {/* MODEL ROWS */}
                                          {isSessionExpanded &&
                                            Object.entries(
                                              session.models ?? {},
                                            )
                                              .filter(([modelName]) => {
                                                if (!appliedFilters?.models)
                                                  return true;
                                                return appliedFilters.models.includes(
                                                  modelName,
                                                );
                                              })
                                              .map(
                                                (
                                                  [modelName, model]: any,
                                                  modelIndex: number,
                                                ) => {
                                                  const modelKey = `${sessionKey}-${modelName}-${modelIndex}`;
                                                  const isModelExpanded =
                                                    expandedModels.has(
                                                      modelKey,
                                                    );

                                                  return (
                                                    <React.Fragment
                                                      key={modelKey}
                                                    >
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
                                                            (model.cached_tokens ??
                                                              0)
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

                                                      {/* PROMPT ROWS */}
                                                      {isModelExpanded &&
                                                        model.prompts?.map(
                                                          (
                                                            prompt: any,
                                                            promptIndex: number,
                                                          ) => (
                                                            <TableRow
                                                              key={`prompt-${modelKey}-${promptIndex}`}
                                                            >
                                                              <TableCell className="pl-16 text-xs text-slate-600">
                                                                {prompt.prompt}
                                                              </TableCell>
                                                              <TableCell>
                                                                {" "}
                                                              </TableCell>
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
                                                },
                                              )}
                                        </React.Fragment>
                                      );
                                    },
                                  )}
                              </React.Fragment>
                            );
                          })}
                      </>
                    ) : (
                      <TableRow>
                        <TableCell>No data available</TableCell>
                        <TableCell> </TableCell>
                        <TableCell> </TableCell>
                        <TableCell> </TableCell>
                        <TableCell> </TableCell>
                        <TableCell> </TableCell>
                      </TableRow>
                    )}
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
