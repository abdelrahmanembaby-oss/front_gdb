import {
  Button,
  Card,
  CardBody,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Input,
  Pagination,
} from "@heroui/react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FaArrowLeft } from "react-icons/fa";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../axios/Axios";
import type {
  LLMUsageRangeReportResponse,
  LLMUsageRangeReportItem,
  LLMUsageSessionListResponse,
  LLMUsageSessionListItem,
  LLMUsageSessionPromptItem,
  LLMUsageSessionPromptsResponse,
} from "../../types/api.types";

const MAX_DATE_RANGE_DAYS = 31;

export default function UserUsageReport() {
  const navigate = useNavigate();
  const { userId } = useParams();
  const now = new Date();
  const [startDate, setStartDate] = useState(() => {
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - 7);
    return start.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => now.toISOString().slice(0, 10));
  const [isQueryEnabled, setIsQueryEnabled] = useState(false);
  const [sessionPage, setSessionPage] = useState(1);
  const [sessionPageSize] = useState(25);
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({});
  const [promptData, setPromptData] = useState<
    Record<
      string,
      {
        items: LLMUsageSessionPromptItem[];
        total: number;
        page: number;
        page_size: number;
        isLoading: boolean;
        error: boolean;
      }
    >
  >({});

  const getRangePayload = () => {
    const startLocal = new Date(`${startDate}T00:00:00`);
    const endLocal = new Date(`${endDate}T00:00:00`);
    endLocal.setDate(endLocal.getDate() + 1);
    return {
      start_date: startLocal.toISOString(),
      end_date: endLocal.toISOString(),
    };
  };

  const fetchSessionPrompts = async (sessionId: string, page = 1) => {
    if (!userId) return;
    setPromptData((prev) => ({
      ...prev,
      [sessionId]: {
        items: prev[sessionId]?.items || [],
        total: prev[sessionId]?.total || 0,
        page,
        page_size: prev[sessionId]?.page_size || 10,
        isLoading: true,
        error: false,
      },
    }));
    try {
      const range = getRangePayload();
      const res = await api.post<LLMUsageSessionPromptsResponse>(
        "/dev/llm-usage/session-prompts",
        {
          ...range,
          user_id: Number(userId),
          session_id: sessionId,
          page,
          page_size: 10,
        }
      );
      setPromptData((prev) => ({
        ...prev,
        [sessionId]: {
          items: res.data.items,
          total: res.data.total,
          page: res.data.page,
          page_size: res.data.page_size,
          isLoading: false,
          error: false,
        },
      }));
    } catch (error) {
      setPromptData((prev) => ({
        ...prev,
        [sessionId]: {
          items: prev[sessionId]?.items || [],
          total: prev[sessionId]?.total || 0,
          page,
          page_size: prev[sessionId]?.page_size || 10,
          isLoading: false,
          error: true,
        },
      }));
    }
  };

  const {
    data,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [
      "llm-usage-range-report",
      userId,
      startDate,
      endDate,
    ],
    queryFn: async () => {
      const range = getRangePayload();
      const res = await api.post<LLMUsageRangeReportResponse>(
        "/dev/llm-usage/range-report",
        {
          ...range,
          user_id: Number(userId),
          include_prompts: true,
          top_level_only: true,
        }
      );
      return res.data;
    },
    enabled: isQueryEnabled,
    placeholderData: keepPreviousData,
  });
  const {
    data: sessionsData,
    isFetching: sessionsFetching,
    isError: sessionsError,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ["llm-usage-sessions", userId, startDate, endDate, sessionPage, sessionPageSize],
    queryFn: async () => {
      const range = getRangePayload();
      const res = await api.post<LLMUsageSessionListResponse>("/dev/llm-usage/sessions", {
        ...range,
        user_id: Number(userId),
        page: sessionPage,
        page_size: sessionPageSize,
      });
      return res.data;
    },
    enabled: isQueryEnabled,
    placeholderData: keepPreviousData,
  });

  const reportItem: LLMUsageRangeReportItem | undefined = useMemo(() => {
    if (!data?.items?.length) return undefined;
    return data.items.find((item) => item.user_id === Number(userId)) || data.items[0];
  }, [data, userId]);

  const byModelRows = useMemo(() => {
    if (!reportItem) return [];
    return Object.entries(reportItem.by_model || {}).map(([model, cost]) => ({
      model,
      cost,
    }));
  }, [reportItem]);

  const tavilyCount = useMemo(() => {
    return reportItem?.by_tool?.["tavily_search"] || 0;
  }, [reportItem]);

  const byDayRows = useMemo(() => {
    if (!reportItem) return [];
    return Object.entries(reportItem.by_day || {})
      .map(([date, summary]) => ({
        date,
        ...summary,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [reportItem]);

  const sessionRows: LLMUsageSessionListItem[] = useMemo(() => {
    return sessionsData?.items || [];
  }, [sessionsData]);

  const sessionTotalPages = useMemo(() => {
    if (!sessionsData) return 1;
    return Math.max(1, Math.ceil(sessionsData.total / sessionsData.page_size));
  }, [sessionsData]);

  const isDateRangeInvalid = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return true;
    return start.getTime() > end.getTime();
  }, [startDate, endDate]);

  const isDateRangeTooLarge = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
    const diff = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
    return diff > MAX_DATE_RANGE_DAYS;
  }, [startDate, endDate]);

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <title>Developer Dashboard - User Usage Report</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="description" content="User LLM usage report." />
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              startContent={<FaArrowLeft />}
              variant="flat"
              className="bg-white shadow-sm border border-slate-200 hover:border-slate-300"
              onPress={() => navigate("/devdashboard/usage")}
            >
              Back to users
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-800">
                Usage Report
              </h1>
              <p className="text-slate-600">User ID: {userId}</p>
            </div>
          </div>
        </div>

        <Card className="border border-slate-200 shadow-sm">
          <CardBody className="p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:flex-1">
              <Input
                type="date"
                label="From"
                value={startDate}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  setSessionPage(1);
                }}
              />
              <Input
                type="date"
                label="To"
                value={endDate}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setSessionPage(1);
                }}
              />
            </div>
            <Button
              variant="flat"
              color="secondary"
              isLoading={isFetching}
              isDisabled={!userId || isDateRangeTooLarge || isDateRangeInvalid}
              onPress={() => {
                setSessionPage(1);
                setIsQueryEnabled(true);
                setExpandedSessions({});
                setPromptData({});
                refetch();
                refetchSessions();
              }}
            >
              Calculate
            </Button>
          </CardBody>
        </Card>
        {isDateRangeInvalid && (
          <Card className="border border-red-200 bg-red-50/70 shadow-sm">
            <CardBody className="px-6 py-4 text-red-700">
              The start date must be before the end date.
            </CardBody>
          </Card>
        )}
        {isDateRangeTooLarge && (
          <Card className="border border-amber-200 bg-amber-50/70 shadow-sm">
            <CardBody className="px-6 py-4 text-amber-800">
              Please keep the range within {MAX_DATE_RANGE_DAYS} days for prompt-level data.
            </CardBody>
          </Card>
        )}
        {isFetching && !data && (
          <Card className="border border-amber-200 bg-amber-50/70 shadow-sm">
            <CardBody className="px-6 py-4">
              <div className="text-sm uppercase tracking-wide text-amber-700">
                Calculating user report...
              </div>
            </CardBody>
          </Card>
        )}

        {isError && (
          <Card className="border border-red-200">
            <CardBody className="p-8 text-center text-red-600">
              Failed to load usage report. Try again.
            </CardBody>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="border border-slate-200 shadow-sm">
            <CardBody className="p-6">
              <h3 className="text-lg font-semibold text-slate-700 mb-4">
                Tokens
              </h3>
              {!data && !isFetching && !isError ? (
                <p className="text-slate-500">Click Calculate to load report.</p>
              ) : isFetching && !data ? (
                <Skeleton className="h-20 w-full rounded-lg" />
              ) : reportItem ? (
                <div className="space-y-2 text-slate-600">
                  <div>Input: {reportItem.input_tokens.toLocaleString()}</div>
                  <div>Output: {reportItem.output_tokens.toLocaleString()}</div>
                  <div>Cached: {reportItem.cached_tokens.toLocaleString()}</div>
                  <div className="font-semibold text-slate-800">
                    Total: {reportItem.total_tokens.toLocaleString()}
                  </div>
                </div>
              ) : (
                <p className="text-slate-500">No usage data for this period.</p>
              )}
            </CardBody>
          </Card>

          <Card className="border border-slate-200 shadow-sm">
            <CardBody className="p-6">
              <h3 className="text-lg font-semibold text-slate-700 mb-4">
                Cost
              </h3>
              {!data && !isFetching && !isError ? (
                <p className="text-slate-500">Click Calculate to load report.</p>
              ) : isFetching && !data ? (
                <Skeleton className="h-20 w-full rounded-lg" />
              ) : reportItem ? (
                <div className="text-3xl font-bold text-slate-800">
                  ${reportItem.total_cost_usd.toFixed(4)}
                </div>
              ) : (
                <p className="text-slate-500">No usage data for this period.</p>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="border border-slate-200 shadow-sm">
            <CardBody className="p-0">
              <Table aria-label="Cost by model">
                <TableHeader>
                  <TableColumn>Model</TableColumn>
                  <TableColumn>Cost (USD)</TableColumn>
                </TableHeader>
                <TableBody
                  emptyContent={
                    !data && !isFetching && !isError
                      ? "Click Calculate to load report"
                      : isFetching && !data
                      ? "Loading report..."
                      : "No model breakdown available"
                  }
                >
                  {byModelRows.map((row) => (
                    <TableRow key={row.model}>
                      <TableCell>{row.model}</TableCell>
                      <TableCell>${row.cost.toFixed(4)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardBody>
          </Card>

          <Card className="border border-slate-200 shadow-sm">
            <CardBody className="p-0">
              <Table aria-label="Cost by day">
                <TableHeader>
                  <TableColumn>Date (UTC)</TableColumn>
                  <TableColumn>Tokens</TableColumn>
                  <TableColumn>Cost (USD)</TableColumn>
                </TableHeader>
                <TableBody
                  emptyContent={
                    !data && !isFetching && !isError
                      ? "Click Calculate to load report"
                      : isFetching && !data
                      ? "Loading report..."
                      : "No daily breakdown available"
                  }
                >
                  {byDayRows.map((row) => (
                    <TableRow key={row.date}>
                      <TableCell>{row.date}</TableCell>
                      <TableCell>{row.total_tokens.toLocaleString()}</TableCell>
                      <TableCell>${row.total_cost_usd.toFixed(4)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardBody>
          </Card>

          <Card className="border border-slate-200 shadow-sm">
            <CardBody className="p-6">
              <h3 className="text-lg font-semibold text-slate-700 mb-4">
                Tavily WebSearch Usage
              </h3>
              {!data && !isFetching && !isError ? (
                <p className="text-slate-500">Click Calculate to load report.</p>
              ) : isFetching && !data ? (
                <Skeleton className="h-12 w-full rounded-lg" />
              ) : reportItem ? (
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold text-slate-800">
                    {tavilyCount.toLocaleString()}
                  </span>
                  <span className="text-slate-500 font-medium">calls</span>
                </div>
              ) : (
                <p className="text-slate-500">No usage data.</p>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-700">Sessions</h3>
            {sessionsData && sessionsData.total > sessionsData.page_size && (
              <Pagination
                total={sessionTotalPages}
                page={sessionPage}
                showControls
                classNames={{
                  cursor: "bg-slate-800 text-white font-semibold",
                }}
                onChange={(page) => {
                  setSessionPage(page);
                  refetchSessions();
                }}
              />
            )}
          </div>
          {!sessionsData && !sessionsFetching && !sessionsError ? (
            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-6 text-slate-500">
                Click Calculate to load session details.
              </CardBody>
            </Card>
          ) : sessionsFetching ? (
            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-6">
                <Skeleton className="h-20 w-full rounded-lg" />
              </CardBody>
            </Card>
          ) : sessionsError ? (
            <Card className="border border-red-200">
              <CardBody className="p-6 text-center text-red-600">
                Failed to load session usage. Try again.
              </CardBody>
            </Card>
          ) : sessionRows.length ? (
            sessionRows.map((session) => {
              const promptInfo = promptData[session.session_id];
              const prompts = promptInfo?.items || [];
              const promptTotal = promptInfo?.total || 0;
              const promptPageSize = promptInfo?.page_size || 10;
              const promptTotalPages = Math.max(1, Math.ceil(promptTotal / promptPageSize));
              const isExpanded = !!expandedSessions[session.session_id];

              return (
                <Card key={session.session_id} className="border border-slate-200 shadow-sm">
                  <CardBody className="p-0">
                    <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-base font-semibold text-slate-800">
                            {session.session_exists
                              ? session.session_name === "New Session"
                                ? "Unnamed Session"
                                : session.session_name || "Unnamed Session"
                              : "Unknown Session"}
                          </div>
                          {!session.session_exists && (
                            <span className="px-2 py-0.5 text-xs font-semibold uppercase tracking-wide rounded-full bg-rose-50 text-rose-600 border border-rose-200">
                              Deleted
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-slate-800 break-all">
                          {session.session_id}
                        </div>
                        {session.last_activity_at && (
                          <div className="text-xs text-slate-500 mt-1">
                            Last active: {new Date(session.last_activity_at).toLocaleString()}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-6 text-sm text-slate-600">
                        <div>
                          <div className="text-xs uppercase tracking-wide text-slate-400">Prompts</div>
                          <div className="text-lg font-semibold text-slate-800">
                            {session.prompt_count}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs uppercase tracking-wide text-slate-400">Cost</div>
                          <div className="text-lg font-semibold text-slate-800">
                            ${session.total_cost_usd.toFixed(4)}
                          </div>
                        </div>
                        <div>
                          <div
                            className="text-xs uppercase tracking-wide text-slate-400"
                            title="Full-trace tokens (includes all steps until the next user prompt)."
                          >
                            Tokens
                          </div>
                          <div className="text-lg font-semibold text-slate-800">
                            {session.total_tokens.toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="flat"
                        onPress={() => {
                          setExpandedSessions((prev) => ({
                            ...prev,
                            [session.session_id]: !isExpanded,
                          }));
                          if (!isExpanded && !promptInfo) {
                            fetchSessionPrompts(session.session_id, 1);
                          }
                        }}
                      >
                        {isExpanded ? "Hide prompts" : "View prompts"}
                      </Button>
                    </div>
                    {isExpanded && (
                      <div className="p-4">
                        {promptInfo?.isLoading ? (
                          <Skeleton className="h-16 w-full rounded-lg" />
                        ) : promptInfo?.error ? (
                          <div className="text-red-600 text-sm">Failed to load prompts.</div>
                        ) : prompts.length ? (
                          <Table aria-label={`Prompts for session ${session.session_id}`}>
                            <TableHeader>
                              <TableColumn>Prompt</TableColumn>
                              <TableColumn>Input</TableColumn>
                              <TableColumn>Output</TableColumn>
                              <TableColumn>Cached</TableColumn>
                              <TableColumn>Total</TableColumn>
                              <TableColumn>Cost (USD)</TableColumn>
                              <TableColumn>Created</TableColumn>
                            </TableHeader>
                            <TableBody>
                              {prompts.map((prompt, index) => (
                                <TableRow key={`${session.session_id}-${index}`}>
                                  <TableCell className="max-w-[480px] truncate">
                                    {prompt.prompt}
                                  </TableCell>
                                  <TableCell>{prompt.input_tokens.toLocaleString()}</TableCell>
                                  <TableCell>{prompt.output_tokens.toLocaleString()}</TableCell>
                                  <TableCell>{prompt.cached_tokens.toLocaleString()}</TableCell>
                                  <TableCell>{prompt.total_tokens.toLocaleString()}</TableCell>
                                  <TableCell>${prompt.total_cost_usd.toFixed(4)}</TableCell>
                                  <TableCell>
                                    {prompt.prompt_created_at
                                      ? new Date(prompt.prompt_created_at).toLocaleString()
                                      : "—"}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        ) : (
                          <div className="text-slate-500 text-sm">No prompts for this session.</div>
                        )}
                        {promptTotal > promptPageSize && (
                          <div className="flex justify-center mt-4">
                            <Pagination
                              total={promptTotalPages}
                              page={promptInfo?.page || 1}
                              showControls
                              classNames={{
                                cursor: "bg-slate-800 text-white font-semibold",
                              }}
                              onChange={(page) => fetchSessionPrompts(session.session_id, page)}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </CardBody>
                </Card>
              );
            })
          ) : (
            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-6 text-slate-500">
                No sessions found for this range.
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
