import {
  Button,
  Card,
  CardBody,
  Select,
  SelectItem,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FaArrowLeft } from "react-icons/fa";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../axios/Axios";
import type {
  LLMUsageMonthlyReportResponse,
  LLMUsageMonthlyReportItem,
} from "../../types/api.types";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export default function UserUsageReport() {
  const navigate = useNavigate();
  const { userId } = useParams();
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);

  const {
    data,
    isError,
    isFetching,
    refetch,
    isFetched,
  } = useQuery({
    queryKey: ["llm-usage-report", userId, year, month],
    queryFn: async () => {
      const res = await api.post<LLMUsageMonthlyReportResponse>(
        "/dev/llm-usage/monthly-report",
        {
          year,
          month,
          user_id: Number(userId),
        }
      );
      return res.data;
    },
    enabled: false,
  });

  const reportItem: LLMUsageMonthlyReportItem | undefined = useMemo(() => {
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
      cost,
    }));
  }, [reportItem]);

  const years = useMemo(() => {
    const current = now.getUTCFullYear();
    return Array.from({ length: 5 }, (_, i) => current - i);
  }, [now]);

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
            <Select
              label="Month"
              selectedKeys={[String(month)]}
              className="w-full md:w-48"
              classNames={{
                trigger:
                  "bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all",
              }}
              onSelectionChange={(keys) => {
                const selected = Number(Array.from(keys)[0]);
                if (selected) setMonth(selected);
              }}
            >
              {MONTHS.map((label, index) => (
                <SelectItem key={String(index + 1)}>
                  {String(label)}
                </SelectItem>
              ))}
            </Select>
            <Select
              label="Year"
              selectedKeys={[String(year)]}
              className="w-full md:w-40"
              classNames={{
                trigger:
                  "bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all",
              }}
              onSelectionChange={(keys) => {
                const selected = Number(Array.from(keys)[0]);
                if (selected) setYear(selected);
              }}
            >
              {years.map((value) => (
                <SelectItem key={String(value)}>
                  {String(value)}
                </SelectItem>
              ))}
            </Select>
            </div>
            <Button
              variant="flat"
              color="secondary"
              isLoading={isFetching}
              isDisabled={!userId}
              onPress={() => refetch()}
            >
              Calculate
            </Button>
          </CardBody>
        </Card>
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
                      <TableCell>${row.cost.toFixed(4)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
