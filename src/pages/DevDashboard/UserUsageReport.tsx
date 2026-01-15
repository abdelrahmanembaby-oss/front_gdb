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
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FaArrowLeft } from "react-icons/fa";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../axios/Axios";
import type {
  LLMUsageRangeReportResponse,
  LLMUsageRangeReportItem,
} from "../../types/api.types";

const DEFAULT_PROMPT_PAGE_SIZE = 25;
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
  const [promptPage, setPromptPage] = useState(1);
  const [promptPageSize, setPromptPageSize] = useState(
    DEFAULT_PROMPT_PAGE_SIZE
  );

  const {
    data,
    isError,
    isFetching,
    refetch,
    isFetched,
  } = useQuery({
    queryKey: [
      "llm-usage-range-report",
      userId,
      startDate,
      endDate,
      promptPage,
      promptPageSize,
    ],
    queryFn: async () => {
      const res = await api.post<LLMUsageRangeReportResponse>(
        "/dev/llm-usage/range-report",
        {
          start_date: new Date(`${startDate}T00:00:00Z`).toISOString(),
          end_date: new Date(`${endDate}T00:00:00Z`).toISOString(),
          user_id: Number(userId),
          prompt_page: promptPage,
          prompt_page_size: promptPageSize,
          include_prompts: true,
        }
      );
      return res.data;
    },
    enabled: false,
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

  const bySessionRows = useMemo(() => {
    if (!reportItem) return [];
    return Object.entries(reportItem.by_session || {}).map(([session, cost]) => ({
      session,
      ...cost,
    }));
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

  const promptGroups = useMemo(() => {
    if (!reportItem?.prompts?.length) return [];
    const grouped: Record<string, typeof reportItem.prompts> = {};
    reportItem.prompts.forEach((prompt) => {
      const key = prompt.session_id || "unknown-session";
      grouped[key] = grouped[key] || [];
      grouped[key].push(prompt);
    });
    return Object.entries(grouped).map(([sessionId, prompts]) => ({
      sessionId,
      prompts,
    }));
  }, [reportItem]);

  const promptTotalPages = useMemo(() => {
    if (!reportItem) return 1;
    const total = reportItem.prompt_total || 0;
    return Math.max(1, Math.ceil(total / reportItem.prompt_page_size));
  }, [reportItem]);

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
                  setPromptPage(1);
                }}
              />
              <Input
                type="date"
                label="To"
                value={endDate}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setPromptPage(1);
                }}
              />
              <Input
                type="number"
                label="Prompts per page"
                min={5}
                max={200}
                value={String(promptPageSize)}
                onChange={(event) => {
                  const next = Number(event.target.value || DEFAULT_PROMPT_PAGE_SIZE);
                  setPromptPageSize(Math.max(5, Math.min(200, next)));
                  setPromptPage(1);
                }}
              />
            </div>
            <Button
              variant="flat"
              color="secondary"
              isLoading={isFetching}
              isDisabled={!userId || isDateRangeTooLarge || isDateRangeInvalid}
              onPress={() => {
                setPromptPage(1);
                refetch();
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
        {isFetching && (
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
              {!isFetched ? (
                <p className="text-slate-500">Click Calculate to load report.</p>
              ) : isFetching ? (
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
              {!isFetched ? (
                <p className="text-slate-500">Click Calculate to load report.</p>
              ) : isFetching ? (
                <Skeleton className="h-20 w-full rounded-lg" />
              ) : reportItem ? (
                <div className="text-3xl font-bold text-slate-800">
                  ${reportItem.total_cost_usd.toFixed(4)}
                </div>
              ) : (
                <p className="text-slate-500">No cost data for this period.</p>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="border border-slate-200 shadow-sm">
            <CardBody className="p-0">
              <Table aria-label="Cost by model">
              <TableHeader>
                <TableColumn>Model</TableColumn>
                <TableColumn>Cost (USD)</TableColumn>
              </TableHeader>
              <TableBody
                emptyContent={
                  !isFetched
                    ? "Click Calculate to load report"
                    : isFetching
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
              <Table aria-label="Cost by session">
                <TableHeader>
                  <TableColumn>Session</TableColumn>
                  <TableColumn>Prompts</TableColumn>
                  <TableColumn>Cost (USD)</TableColumn>
                </TableHeader>
                <TableBody
                  emptyContent={
                    !isFetched
                      ? "Click Calculate to load report"
                      : isFetching
                      ? "Loading report..."
                      : "No session breakdown available"
                  }
                >
                  {bySessionRows.map((row) => (
                    <TableRow key={row.session}>
                      <TableCell className="max-w-[240px] truncate">
                        {row.session}
                      </TableCell>
                      <TableCell>{row.prompt_count}</TableCell>
                      <TableCell>${row.total_cost_usd.toFixed(4)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardBody>
          </Card>
        </div>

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
                  !isFetched
                    ? "Click Calculate to load report"
                    : isFetching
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

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-700">
              Prompts by chat
            </h3>
            {reportItem && reportItem.prompt_total > 0 && (
              <Pagination
                total={promptTotalPages}
                page={promptPage}
                showControls
                classNames={{
                  cursor: "bg-slate-800 text-white font-semibold",
                }}
                onChange={(page) => {
                  setPromptPage(page);
                  refetch();
                }}
              />
            )}
          </div>
          {!isFetched ? (
            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-6 text-slate-500">
                Click Calculate to load prompt details.
              </CardBody>
            </Card>
          ) : isFetching ? (
            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-6">
                <Skeleton className="h-20 w-full rounded-lg" />
              </CardBody>
            </Card>
          ) : promptGroups.length ? (
            promptGroups.map((group) => (
              <Card key={group.sessionId} className="border border-slate-200 shadow-sm">
                <CardBody className="p-0">
                  <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                    <div className="text-sm text-slate-500">Session</div>
                    <div className="font-semibold text-slate-800 break-all">
                      {group.sessionId}
                    </div>
                  </div>
                  <Table aria-label={`Prompts for session ${group.sessionId}`}>
                    <TableHeader>
                      <TableColumn>Started</TableColumn>
                      <TableColumn>Model</TableColumn>
                      <TableColumn>Tokens</TableColumn>
                      <TableColumn>Cost (USD)</TableColumn>
                      <TableColumn>Prompt</TableColumn>
                    </TableHeader>
                    <TableBody>
                      {group.prompts.map((prompt) => (
                        <TableRow key={prompt.observation_id || `${prompt.session_id}-${prompt.started_at}`}>
                          <TableCell>
                            {prompt.started_at
                              ? new Date(prompt.started_at).toLocaleString()
                              : "—"}
                          </TableCell>
                          <TableCell>{prompt.model}</TableCell>
                          <TableCell>{prompt.total_tokens.toLocaleString()}</TableCell>
                          <TableCell>${prompt.cost_usd.toFixed(4)}</TableCell>
                          <TableCell className="max-w-[420px] truncate">
                            {prompt.prompt || "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardBody>
              </Card>
            ))
          ) : (
            <Card className="border border-slate-200 shadow-sm">
              <CardBody className="p-6 text-slate-500">
                No prompt data available for this range.
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
