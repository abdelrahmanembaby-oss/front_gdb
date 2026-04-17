import {
  Card,
  CardBody,
  Input,
  Button,
  Spinner,
  Chip,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
} from "@heroui/react";

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { FaChevronRight, FaChevronDown, FaHome, FaArrowLeft } from "react-icons/fa";
import {
  HiOutlineCloudUpload,
  HiOutlineCog,
  HiOutlineMap,
  HiOutlineCloud,
  HiOutlineDatabase,
  HiOutlineServer,
  HiOutlineCurrencyDollar,
  HiOutlineCalendar,
  HiOutlineRefresh,
  HiOutlineOfficeBuilding,
} from "react-icons/hi";
import api from "../../axios/Axios";
import { applyBillingSummaryToUser } from "./billingSummary";

interface PerformanceItem {
  task_id: number;
  session_id: string;
  tool_name: string;
  intent: string;
  user_name: string;
  job_name?: string;
  executor: string;
  created_at: string;
  duration_seconds: number;
  estimated_cost: number;
  tier_name: string;
  allocated_cpu: number;
  allocated_mem_mib: number;
  user: {
    id: number;
    full_name: string;
    email: string;
  };
}

interface StorageFileDetail {
  file_id: string;
  size_bytes: number;
  created_at: string;
  deleted_at?: string | null;
  cost: number;
}

type Session = {
  id: string;
  cost: number;
  file_count?: number;
  jobs: PerformanceItem[];
  file_details?: StorageFileDetail[];
};

type ComponentNode = {
  cost: number;
  sessions?: Record<string, Session>;
  server_vm?: number;
  database_vm?: number;
  redis_vm?: number;
  artifact_registry?: number;
  vector_tile?: number;
  raster_tile?: number;
  raster_tile_gateway_cost?: number;
  vector_tile_cost?: number;
  vector_tile_gateway_cost?: number;
  raster_tile_cost?: number;
  tile_count?: number;
  worker_pool_light?: number;
  worker_pool_heavy?: number;
  worker_pool_beat?: number;
  api?: number;
  web?: number;
  flower?: number;
};

type UserNode = {
  id: number;
  name: string;
  email: string;
  cost: number;
  components: Record<string, ComponentNode>;
};

/* ─── helpers ─── */

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function hasDedicatedAllocation(job: Pick<PerformanceItem, "allocated_cpu" | "allocated_mem_mib">) {
  return job.allocated_cpu > 0 && job.allocated_mem_mib > 0;
}

function formatAllocation(job: Pick<PerformanceItem, "allocated_cpu" | "allocated_mem_mib" | "executor">) {
  if (!hasDedicatedAllocation(job)) return `${job.executor.replace("_", " ")} shared`;
  return `${job.allocated_cpu}c · ${(job.allocated_mem_mib / 1024).toFixed(1)} GB`;
}

function avatarGradient(email: string): string {
  const palettes = [
    "from-violet-500 to-purple-600",
    "from-sky-400 to-blue-600",
    "from-emerald-400 to-teal-600",
    "from-amber-400 to-orange-500",
    "from-rose-400 to-pink-600",
    "from-indigo-400 to-indigo-600",
    "from-teal-400 to-cyan-600",
  ];
  const idx =
    email.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0) %
    palettes.length;
  return palettes[idx];
}

const COMPONENT_META: Record<
  string,
  {
    label: string;
    icon: React.ReactNode;
    iconBg: string;
    textColor: string;
    rowBg: string;
    borderColor: string;
  }
> = {
  upload: {
    label: "Data Upload",
    icon: <HiOutlineCloudUpload className="w-4 h-4" />,
    iconBg: "bg-sky-100 text-sky-600",
    textColor: "text-sky-700",
    rowBg: "hover:bg-sky-50/40",
    borderColor: "border-l-sky-400",
  },
  processing: {
    label: "Data Processing",
    icon: <HiOutlineCog className="w-4 h-4" />,
    iconBg: "bg-violet-100 text-violet-600",
    textColor: "text-violet-700",
    rowBg: "hover:bg-violet-50/40",
    borderColor: "border-l-violet-400",
  },
  mapbox: {
    label: "Mapbox Tiles",
    icon: <HiOutlineMap className="w-4 h-4" />,
    iconBg: "bg-emerald-100 text-emerald-600",
    textColor: "text-emerald-700",
    rowBg: "hover:bg-emerald-50/40",
    borderColor: "border-l-emerald-400",
  },
  cloud_run: {
    label: "Cloud run services",
    icon: <HiOutlineCloud className="w-4 h-4" />,
    iconBg: "bg-amber-100 text-amber-600",
    textColor: "text-amber-700",
    rowBg: "hover:bg-amber-50/40",
    borderColor: "border-l-amber-400",
  },
  bucket: {
    label: "Bucket Storage",
    icon: <HiOutlineDatabase className="w-4 h-4" />,
    iconBg: "bg-rose-100 text-rose-600",
    textColor: "text-rose-700",
    rowBg: "hover:bg-rose-50/40",
    borderColor: "border-l-rose-400",
  },
  infrastructure: {
    label: "Infrastructure",
    icon: <HiOutlineServer className="w-4 h-4" />,
    iconBg: "bg-slate-100 text-slate-600",
    textColor: "text-slate-700",
    rowBg: "hover:bg-slate-50/60",
    borderColor: "border-l-slate-400",
  },
};

const COMPONENT_ORDER = [
  "upload",
  "processing",
  "mapbox",
  "cloud_run",
  "bucket",
  "infrastructure",
];

// These components are always shown (even with $0 / no data)
const ALWAYS_SHOW = new Set(["upload", "processing"]);

const EXPANDABLE = new Set([
  "upload",
  "processing",
  "mapbox",
  "cloud_run",
  "infrastructure",
  "bucket",
]);

// Number of sessions to show per page inside each component
const SESSIONS_PAGE_SIZE = 10;

export default function UserHierarchyReport() {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Per-component session pagination: key = `${userEmail}-${compKey}`, value = page number
  const [sessionPages, setSessionPages] = useState<Record<string, number>>({});

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const getSessionPage = (key: string) => sessionPages[key] ?? 1;
  const setSessionPage = (key: string, page: number) =>
    setSessionPages((prev) => ({ ...prev, [key]: page }));

  // Calculate tomorrow's date for max date constraint
  const getTomorrowDate = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  };

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });

  const [endDate, setEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const [dateError, setDateError] = useState<string>("");

  const maxDate = getTomorrowDate();

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    setDateError("");
    if (value > endDate) {
      setDateError("Start date cannot be after end date");
    }
  };

  const handleEndDateChange = (value: string) => {
    setEndDate(value);
    setDateError("");
    if (value < startDate) {
      setDateError("End date cannot be before start date");
    }
  };

  const isFetchDisabled = useMemo(() => {
    return startDate > endDate || !!dateError;
  }, [startDate, endDate, dateError]);

  const { data: baseUsers = [], isLoading: isUsersLoading } = useQuery({
    queryKey: ["base-users"],
    queryFn: async () => {
      const res = await api.get("/metrics/users/base");
      return res.data;
    },
  });

  const fetchAllPerformance = async () => {
    const first = await api.post("/admin/reports/performance", {
      start_date: new Date(`${startDate}T00:00:00Z`).toISOString(),
      end_date: new Date(`${endDate}T23:59:59Z`).toISOString(),
      page: 1,
      page_size: 100,
    });

    const total = first.data.total;
    const pageSize = first.data.page_size;
    const totalPages = Math.ceil(total / pageSize);

    const remainingPagesRequests = Array.from(
      { length: totalPages - 1 },
      (_, i) =>
        api.post("/admin/reports/performance", {
          start_date: new Date(`${startDate}T00:00:00Z`).toISOString(),
          end_date: new Date(`${endDate}T23:59:59Z`).toISOString(),
          page: i + 2,
          page_size: 100,
        })
    );

    const responses = await Promise.all(remainingPagesRequests);

    return [
      ...first.data.items,
      ...responses.flatMap((r) => r.data.items),
    ];
  };

  /* ─── fetch performance (ALL pages at once) ─── */
  const {
    data: performanceData = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["performance", startDate, endDate],
    queryFn: fetchAllPerformance,
    enabled: !isFetchDisabled,
  });

  /* ─── fetch billing ─── */
  const { data: billingSummaries = [], isLoading: isBillingLoading } = useQuery(
    {
      queryKey: ["billing-summary", startDate, endDate],
      enabled: baseUsers.length > 0 && !isFetchDisabled,
      queryFn: async () => {
        const results = await Promise.all(
          baseUsers.map(async (user: any) => {
            const res = await api.get("/metrics/usage/summary", {
              params: {
                user_id: user.id,
                start_date: startDate,
                end_date: endDate,
              },
            });
            return { user_id: user.id, ...res.data.summary };
          }),
        );
        return results;
      },
    },
  );

  const isReportLoading = isLoading || isUsersLoading || isBillingLoading;

  /* ─── build hierarchy ─── */
  const hierarchy = useMemo(() => {
    const company = { totalCost: 0, users: {} as Record<string, UserNode> };

    // STEP 1: Create ALL users first
    baseUsers.forEach((user: any) => {
      company.users[user.email] = {
        id: user.id,
        name: user.full_name,
        email: user.email,
        cost: 0,
        components: {
          upload: { cost: 0, sessions: {} },
          processing: { cost: 0, sessions: {} },
          mapbox: { cost: 0 },
          cloud_run: { cost: 0 },
          bucket: { cost: 0, sessions: {} },
          infrastructure: {
            cost: 0,
            server_vm: 0,
            database_vm: 0,
            redis_vm: 0,
            artifact_registry: 0,
          },
        },
      };
    });

    // STEP 2: Aggregate costs from ALL performance items across ALL pages
    performanceData.forEach((item: PerformanceItem) => {
      const email = item.user.email;
      const name = item.user.full_name;
      const toolName = item.tool_name?.toLowerCase().replace(/\s+/g, "_");
      const component = toolName === "preprocess_asset" ? "upload" : "processing";

      if (!company.users[email]) {
        company.users[email] = {
          id: item.user.id,
          name,
          email,
          cost: 0,
          components: {
            upload: { cost: 0, sessions: {} },
            processing: { cost: 0, sessions: {} },
            mapbox: { cost: 0 },
            cloud_run: { cost: 0 },
            bucket: { cost: 0, sessions: {} },
            infrastructure: {
              cost: 0,
              server_vm: 0,
              database_vm: 0,
              redis_vm: 0,
            },
          },
        };
      }

      const user = company.users[email];
      const cost = item.estimated_cost || 0;
      user.cost += cost;
      company.totalCost += cost;

      const comp = user.components[component];
      comp.cost += cost;
      if (!comp.sessions![item.session_id]) {
        comp.sessions![item.session_id] = {
          id: item.session_id,
          cost: 0,
          jobs: [],
        };
      }
      const session = comp.sessions![item.session_id];
      session.cost += cost;
      session.jobs.push(item);
    });

    // STEP 3: Apply billing summaries (mapbox, bucket, cloud_run, infra)
    billingSummaries.forEach((summary: any) => {
      const user = Object.values(company.users).find(
        (u) => u.id === summary.user_id,
      );
      if (!user) return;
      const totals = applyBillingSummaryToUser(user, summary);
      company.totalCost +=
        totals.mapboxCost +
        totals.bucketCost +
        totals.cloudRunTotal +
        totals.infraTotal;
    });

    return company;
  }, [performanceData, billingSummaries, baseUsers]);

  /* ─── Job table ─── */
  const JobTable = ({ jobs }: { jobs: PerformanceItem[] }) => (
    <Table
      aria-label="Job details"
      removeWrapper
      classNames={{
        base: "rounded-xl border border-slate-200 overflow-hidden",
        th: "bg-slate-50 text-slate-400 text-xs font-semibold uppercase tracking-wider py-2.5 px-4",
        td: "py-3 px-4 text-sm border-b border-slate-100 last:border-0",
        tr: "hover:bg-slate-50/80 transition-colors",
      }}
    >
      <TableHeader>
        <TableColumn>Job</TableColumn>
        <TableColumn>Created</TableColumn>
        <TableColumn>Tier</TableColumn>
        <TableColumn>Footprint</TableColumn>
        <TableColumn>Duration</TableColumn>
        <TableColumn>Cost</TableColumn>
      </TableHeader>
      <TableBody>
        {jobs.map((job, i) => (
          <TableRow key={i}>
            <TableCell>
              <div className="font-medium text-slate-800">{job.tool_name}</div>
              {job.tool_name === "PREPROCESS ASSET" && job.intent && (
                <div className="text-xs text-slate-400 mt-0.5">
                  {job.intent}
                </div>
              )}
            </TableCell>
            <TableCell className="text-slate-500 whitespace-nowrap text-xs">
              {new Date(job.created_at).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </TableCell>
            <TableCell>
              <Chip
                size="sm"
                variant="flat"
                classNames={{
                  base: "bg-slate-100 border-0",
                  content: "text-slate-600 text-xs font-medium px-1",
                }}
              >
                {job.tier_name}
              </Chip>
            </TableCell>
            <TableCell className="text-slate-500 font-mono text-xs whitespace-nowrap">
              {formatAllocation(job)}
            </TableCell>
            <TableCell className="text-slate-500 font-mono text-xs">
              {job.duration_seconds}s
            </TableCell>
            <TableCell>
              <span className="font-bold text-slate-800">
                {job.estimated_cost === 0 && !hasDedicatedAllocation(job)
                  ? "N/A"
                  : `$${job.estimated_cost?.toFixed(4)}`}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  /* ─── render ─── */
  const users = Object.values(hierarchy.users);

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* ── Page header ── */}
        <div className="flex items-center justify-between">
          <div className="flex items-start gap-4">
            <div className="flex items-center gap-2">
              <Button
                startContent={<FaHome />}
                onPress={() => navigate("/")}
                variant="flat"
                size="sm"
                className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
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
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Job Cost Report
              </h1>
              <p className="text-sm text-slate-400 mt-0.5">
                Breakdown by user, service, and session
              </p>
            </div>
          </div>
          {!isLoading && users.length > 0 && (
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm">
              <HiOutlineCurrencyDollar className="w-4 h-4 text-slate-400" />
              <span className="text-lg font-bold text-slate-900">
                ${hierarchy.totalCost.toFixed(4)}
              </span>
              <span className="text-xs text-slate-400 ml-0.5">total</span>
            </div>
          )}
        </div>

        {/* ── Date filter ── */}
        <Card shadow="none" className="border border-slate-200 bg-white">
          <CardBody className="flex flex-col gap-3 py-3 px-4">
            <div className="flex flex-row flex-wrap gap-3 items-end">
              <HiOutlineCalendar className="w-4 h-4 text-slate-400 self-center shrink-0" />
              <Input
                type="date"
                label="Start Date"
                labelPlacement="outside"
                size="sm"
                value={startDate}
                max={maxDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                classNames={{
                  label: "text-xs font-medium text-slate-500 mb-0.5",
                  inputWrapper: `bg-slate-50 border ${
                    dateError && startDate > endDate
                      ? "border-red-300"
                      : "border-slate-200"
                  } shadow-none h-9 hover:border-slate-400 focus-within:border-slate-700`,
                  input: "text-sm text-slate-800",
                }}
              />
              <Input
                type="date"
                label="End Date"
                labelPlacement="outside"
                size="sm"
                value={endDate}
                min={startDate}
                max={maxDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
                classNames={{
                  label: "text-xs font-medium text-slate-500 mb-0.5",
                  inputWrapper: `bg-slate-50 border ${
                    dateError && endDate < startDate
                      ? "border-red-300"
                      : "border-slate-200"
                  } shadow-none h-9 hover:border-slate-400 focus-within:border-slate-700`,
                  input: "text-sm text-slate-800",
                }}
              />
              <Button
                size="sm"
                onPress={() => refetch()}
                isDisabled={isFetchDisabled}
                startContent={<HiOutlineRefresh className="w-3.5 h-3.5" />}
                className={`${
                  isFetchDisabled
                    ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                    : "bg-slate-800 text-white"
                } font-medium h-9 px-4 rounded-lg self-end`}
              >
                Fetch
              </Button>
            </div>
            {dateError && (
              <div className="flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-lg">
                <svg
                  className="w-4 h-4 text-red-500 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <p className="text-xs text-red-600 font-medium">{dateError}</p>
              </div>
            )}
            <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 border border-blue-200 rounded-lg">
              <svg
                className="w-4 h-4 text-blue-500 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <p className="text-xs text-blue-600">
                Dates cannot be selected after tomorrow
              </p>
            </div>
          </CardBody>
        </Card>

        {/* ── Loading ── */}
        {isReportLoading && (
          <Card shadow="none" className="border border-slate-200 bg-white">
            <CardBody className="flex flex-col items-center justify-center py-20 gap-3">
              <Spinner size="lg" color="default" />
              <p className="text-sm text-slate-400">Loading cost data…</p>
            </CardBody>
          </Card>
        )}

        {/* ── Empty ── */}
        {!isReportLoading && users.length === 0 && (
          <Card shadow="none" className="border border-slate-200 bg-white">
            <CardBody className="flex flex-col items-center justify-center py-20 gap-2">
              <HiOutlineCurrencyDollar className="w-10 h-10 text-slate-200" />
              <p className="text-slate-400 text-sm">
                No cost data for selected period
              </p>
            </CardBody>
          </Card>
        )}

        {/* ── Hierarchy tree ── */}
        {!isReportLoading && users.length > 0 && (
          <Card
            shadow="none"
            className="border border-slate-200 bg-white overflow-hidden"
          >
            <CardBody className="p-0">
              {/* ── L0: Company row ── */}
              <div className="flex items-center justify-between px-5 py-4 bg-slate-900">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <HiOutlineOfficeBuilding className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <div className="text-white font-semibold text-sm leading-tight">
                      Companyz
                    </div>
                    <div className="text-slate-400 text-xs">
                      {users.length} {users.length === 1 ? "user" : "users"}
                    </div>
                  </div>
                </div>
                <span className="text-white font-bold text-base">
                  ${hierarchy.totalCost.toFixed(4)}
                </span>
              </div>

              {/* ── L1: Users ── */}
              {users.map((user, uIdx) => {
                const userKey = user.email;
                const isUserOpen = expanded.has(userKey);

                // Components to show:
                // - ALWAYS_SHOW components are always included (upload, processing)
                // - Other components only shown when cost > 0
                const activeComps = COMPONENT_ORDER.filter(
                  (k) => ALWAYS_SHOW.has(k) || user.components[k]?.cost > 0,
                );

                // Count of components with actual data (for the chip label)
                const activeCompsWithData = COMPONENT_ORDER.filter(
                  (k) => user.components[k]?.cost > 0,
                );

                return (
                  <div
                    key={user.email}
                    className={uIdx > 0 ? "border-t border-slate-100" : ""}
                  >
                    {/* User row */}
                    <div
                      className="flex items-center justify-between pr-5 py-3.5 cursor-pointer hover:bg-slate-50 transition-colors group"
                      style={{ paddingLeft: "1.25rem" }}
                      onClick={() => toggle(userKey)}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400 group-hover:text-slate-600 transition-colors w-3 shrink-0">
                          {isUserOpen ? (
                            <FaChevronDown size={10} />
                          ) : (
                            <FaChevronRight size={10} />
                          )}
                        </span>
                        <div
                          className={`w-8 h-8 rounded-full bg-gradient-to-br ${avatarGradient(
                            user.email,
                          )} flex items-center justify-center text-white text-xs font-bold shrink-0`}
                        >
                          {initials(user.name)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-800 text-sm leading-tight">
                            {user.name}
                          </div>
                          <div className="text-xs text-slate-400 leading-tight">
                            {user.email}
                          </div>
                        </div>
                        {!isUserOpen && (
                          <Chip
                            size="sm"
                            variant="flat"
                            classNames={{
                              base: "bg-slate-100 border-0 ml-1",
                              content: "text-slate-500 text-xs font-medium",
                            }}
                          >
                            {activeCompsWithData.length} services
                          </Chip>
                        )}
                      </div>
                      <span className="font-bold text-slate-800 text-sm">
                        ${user.cost.toFixed(4)}
                      </span>
                    </div>

                    {/* ── L2: Components ── */}
                    {isUserOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/30">
                        {activeComps.map((compKey, cIdx) => {
                          const comp = user.components[compKey];
                          const meta = COMPONENT_META[compKey];
                          const compId = `${user.email}-${compKey}`;
                          const isExpandable = EXPANDABLE.has(compKey);
                          const isCompOpen = expanded.has(compId);

                          const hasNoData = comp.cost === 0 && ALWAYS_SHOW.has(compKey);

                          // All sessions for this component
                          const allSessions = comp.sessions
                            ? Object.values(comp.sessions)
                            : [];

                          // Per-component pagination
                          const currentSessionPage = getSessionPage(compId);
                          const totalSessionPages = Math.ceil(
                            allSessions.length / SESSIONS_PAGE_SIZE,
                          );
                          const paginatedSessions = allSessions.slice(
                            (currentSessionPage - 1) * SESSIONS_PAGE_SIZE,
                            currentSessionPage * SESSIONS_PAGE_SIZE,
                          );

                          return (
                            <div
                              key={compKey}
                              className={
                                cIdx > 0 ? "border-t border-slate-100" : ""
                              }
                            >
                              {/* Component row */}
                              <div
                                className={`flex items-center justify-between pr-5 py-3 border-l-2 transition-colors ${
                                  meta.borderColor
                                } ${
                                  isExpandable && !hasNoData
                                    ? `cursor-pointer ${meta.rowBg}`
                                    : hasNoData
                                    ? "opacity-50 cursor-default"
                                    : ""
                                } ${isCompOpen ? "bg-white" : ""}`}
                                style={{ paddingLeft: "3.5rem" }}
                                onClick={() =>
                                  isExpandable && !hasNoData && toggle(compId)
                                }
                              >
                                <div className="flex items-center gap-3">
                                  <span className="text-slate-400 w-3 shrink-0">
                                    {isExpandable && !hasNoData ? (
                                      isCompOpen ? (
                                        <FaChevronDown size={9} />
                                      ) : (
                                        <FaChevronRight size={9} />
                                      )
                                    ) : (
                                      <span className="w-3 block" />
                                    )}
                                  </span>
                                  <span
                                    className={`p-1.5 rounded-lg ${meta.iconBg} shrink-0`}
                                  >
                                    {meta.icon}
                                  </span>
                                  <span className="text-sm font-medium text-slate-700">
                                    {meta.label}
                                  </span>

                                  {/* No data badge for always-shown components */}
                                  {hasNoData && (
                                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-400 font-medium">
                                      No data
                                    </span>
                                  )}

                                  {compKey === "mapbox" &&
                                    (comp.tile_count || 0) > 0 && (
                                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-700 font-medium">
                                        {(
                                          comp.tile_count || 0
                                        ).toLocaleString()}{" "}
                                        tiles
                                      </span>
                                    )}

                                  {(compKey === "upload" ||
                                    compKey === "processing" ||
                                    compKey === "bucket") &&
                                    allSessions.length > 0 && (
                                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-medium">
                                        {allSessions.length}{" "}
                                        session
                                        {allSessions.length !== 1 ? "s" : ""}
                                      </span>
                                    )}
                                </div>
                                <span className="text-sm font-bold text-slate-700">
                                  ${comp.cost.toFixed(4)}
                                </span>
                              </div>

                              {/* ── L3: Expanded content ── */}
                              {isCompOpen && (
                                <div className="bg-white border-t border-slate-100">
                                  {/* Upload / Processing / Bucket → sessions (paginated) */}
                                  {(compKey === "upload" ||
                                    compKey === "processing" ||
                                    compKey === "bucket") && (
                                    <>
                                      {allSessions.length === 0 ? (
                                        /* Empty state inside expanded component */
                                        <div
                                          className="flex flex-col items-center justify-center py-8 gap-2"
                                          style={{ paddingLeft: "6rem" }}
                                        >
                                          <svg
                                            className="w-8 h-8 text-slate-200"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                          >
                                            <path
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                              strokeWidth={1.5}
                                              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                            />
                                          </svg>
                                          <p className="text-xs text-slate-400">
                                            No sessions in this period
                                          </p>
                                        </div>
                                      ) : (
                                        <>
                                          {paginatedSessions.map(
                                            (session: Session) => {
                                              const sessionKey = `${compId}-${session.id}`;
                                              const isSessionOpen =
                                                expanded.has(sessionKey);

                                              return (
                                                <div
                                                  key={session.id}
                                                  className="border-t border-slate-100 first:border-t-0"
                                                >
                                                  {/* Session row */}
                                                  <div
                                                    className="flex items-center justify-between pr-5 py-2.5 cursor-pointer hover:bg-slate-50 transition-colors"
                                                    style={{
                                                      paddingLeft: "6rem",
                                                    }}
                                                    onClick={() =>
                                                      toggle(sessionKey)
                                                    }
                                                  >
                                                    <div className="flex items-center gap-2.5">
                                                      <span className="text-slate-400 w-3 shrink-0">
                                                        {isSessionOpen ? (
                                                          <FaChevronDown
                                                            size={8}
                                                          />
                                                        ) : (
                                                          <FaChevronRight
                                                            size={8}
                                                          />
                                                        )}
                                                      </span>
                                                      <div className="flex flex-col">
                                                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide leading-tight">
                                                          Session
                                                        </span>
                                                        <span className="font-mono text-xs text-slate-400 leading-tight max-w-xs truncate">
                                                          {session.id}
                                                        </span>
                                                      </div>
                                                      {session.jobs.length > 0 && (
                                                        <Chip
                                                          size="sm"
                                                          variant="flat"
                                                          classNames={{
                                                            base: "bg-slate-100 border-0",
                                                            content:
                                                              "text-slate-500 text-xs",
                                                          }}
                                                        >
                                                          {session.jobs.length}{" "}
                                                          {session.jobs.length === 1
                                                            ? "job"
                                                            : "jobs"}
                                                        </Chip>
                                                      )}
                                                      {session.file_count && (
                                                        <Chip
                                                          size="sm"
                                                          variant="flat"
                                                          classNames={{
                                                            base: "bg-rose-100 border-0",
                                                            content:
                                                              "text-rose-600 text-xs",
                                                          }}
                                                        >
                                                          {session.file_count} files
                                                        </Chip>
                                                      )}
                                                    </div>
                                                    <span className="text-sm font-bold text-slate-700">
                                                      ${session.cost.toFixed(4)}
                                                    </span>
                                                  </div>

                                                  {/* ── L4: Jobs table ── */}
                                                  {isSessionOpen &&
                                                    session.jobs.length > 0 && (
                                                      <div
                                                        className="px-5 pb-3 pt-1"
                                                        style={{
                                                          paddingLeft: "6.5rem",
                                                        }}
                                                      >
                                                        <JobTable
                                                          jobs={session.jobs}
                                                        />
                                                        {session.file_details &&
                                                          session.file_details
                                                            .length > 0 && (
                                                            <div
                                                              style={{
                                                                paddingLeft:
                                                                  "6.5rem",
                                                              }}
                                                              className="pb-4"
                                                            >
                                                              <Table
                                                                aria-label="Storage files"
                                                                removeWrapper
                                                                classNames={{
                                                                  base: "rounded-xl border border-rose-200 overflow-hidden mt-3",
                                                                  th: "bg-rose-50 text-rose-500 text-xs font-semibold uppercase tracking-wider py-2 px-4",
                                                                  td: "py-2 px-4 text-sm",
                                                                }}
                                                              >
                                                                <TableHeader>
                                                                  <TableColumn>
                                                                    File
                                                                  </TableColumn>
                                                                  <TableColumn>
                                                                    Size
                                                                  </TableColumn>
                                                                  <TableColumn>
                                                                    Created
                                                                  </TableColumn>
                                                                  <TableColumn>
                                                                    Deleted
                                                                  </TableColumn>
                                                                  <TableColumn>
                                                                    Cost
                                                                  </TableColumn>
                                                                </TableHeader>
                                                                <TableBody>
                                                                  {session.file_details.map(
                                                                    (file) => (
                                                                      <TableRow
                                                                        key={
                                                                          file.file_id
                                                                        }
                                                                      >
                                                                        <TableCell className="font-mono text-xs">
                                                                          {file.file_id.slice(
                                                                            0,
                                                                            8,
                                                                          )}
                                                                          ...
                                                                        </TableCell>
                                                                        <TableCell>
                                                                          {(
                                                                            file.size_bytes /
                                                                            1024 **
                                                                              3
                                                                          ).toFixed(
                                                                            2,
                                                                          )}{" "}
                                                                          GB
                                                                        </TableCell>
                                                                        <TableCell>
                                                                          {new Date(
                                                                            file.created_at,
                                                                          ).toLocaleDateString()}
                                                                        </TableCell>
                                                                        <TableCell>
                                                                          {file.deleted_at
                                                                            ? new Date(
                                                                                file.deleted_at,
                                                                              ).toLocaleDateString()
                                                                            : "Active"}
                                                                        </TableCell>
                                                                        <TableCell className="font-bold">
                                                                          $
                                                                          {file.cost.toFixed(
                                                                            4,
                                                                          )}
                                                                        </TableCell>
                                                                      </TableRow>
                                                                    ),
                                                                  )}
                                                                </TableBody>
                                                              </Table>
                                                            </div>
                                                          )}
                                                      </div>
                                                    )}
                                                </div>
                                              );
                                            },
                                          )}

                                          {/* ── Session pagination: rendered directly below this component's sessions ── */}
                                          {totalSessionPages > 1 && (
                                            <div className="flex items-center justify-center gap-3 py-3 border-t border-slate-100 bg-slate-50/60">
                                              <Button
                                                size="sm"
                                                variant="flat"
                                                isDisabled={
                                                  currentSessionPage === 1
                                                }
                                                onPress={() =>
                                                  setSessionPage(
                                                    compId,
                                                    currentSessionPage - 1,
                                                  )
                                                }
                                                className="bg-slate-100 text-slate-600 h-7 px-3 text-xs"
                                              >
                                                Prev
                                              </Button>
                                              <span className="text-xs text-slate-400">
                                                Page {currentSessionPage} of{" "}
                                                {totalSessionPages}
                                              </span>
                                              <Button
                                                size="sm"
                                                variant="flat"
                                                isDisabled={
                                                  currentSessionPage ===
                                                  totalSessionPages
                                                }
                                                onPress={() =>
                                                  setSessionPage(
                                                    compId,
                                                    currentSessionPage + 1,
                                                  )
                                                }
                                                className="bg-slate-100 text-slate-600 h-7 px-3 text-xs"
                                              >
                                                Next
                                              </Button>
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </>
                                  )}

                                  {/* Cloud Run → breakdown table */}
                                  {compKey === "cloud_run" && (
                                    <div
                                      className="px-5 py-3"
                                      style={{ paddingLeft: "6.5rem" }}
                                    >
                                      {(comp.tile_count || 0) > 0 && (
                                        <div className="flex items-center gap-3 px-4 py-3 mb-3 rounded-xl bg-emerald-50 border border-emerald-100">
                                          <HiOutlineMap className="w-5 h-5 text-emerald-500 shrink-0" />
                                          <div>
                                            <div className="text-sm font-semibold text-emerald-800">
                                              {(
                                                comp.tile_count || 0
                                              ).toLocaleString()}{" "}
                                              tiles loaded
                                            </div>
                                            <div className="text-xs text-emerald-600">
                                              Total tile requests this period
                                            </div>
                                          </div>
                                          <div className="ml-auto font-bold text-emerald-700">
                                            ${comp.cost.toFixed(4)}
                                          </div>
                                        </div>
                                      )}
                                      <Table
                                        aria-label="Cloud Run breakdown"
                                        removeWrapper
                                        classNames={{
                                          base: "rounded-xl border border-slate-200 overflow-hidden",
                                          th: "bg-slate-50 text-slate-400 text-xs font-semibold uppercase tracking-wider py-2.5 px-4",
                                          td: "py-3 px-4 text-sm",
                                          tr: "border-b border-slate-100 last:border-0",
                                        }}
                                      >
                                        <TableHeader>
                                          <TableColumn>Tile Type</TableColumn>
                                          <TableColumn>Cost</TableColumn>
                                        </TableHeader>
                                        <TableBody>
                                          {[
                                            {
                                              label: "Vector origin",
                                              value:
                                                comp.vector_tile_cost || 0,
                                            },
                                            {
                                              label: "Vector gateway",
                                              value:
                                                comp.vector_tile_gateway_cost ||
                                                0,
                                            },
                                            {
                                              label: "Raster origin",
                                              value:
                                                comp.raster_tile_cost || 0,
                                            },
                                            {
                                              label: "Raster gateway",
                                              value:
                                                comp.raster_tile_gateway_cost ||
                                                0,
                                            },
                                            {
                                              label: "API",
                                              value: comp.api || 0,
                                            },
                                            {
                                              label: "Web",
                                              value: comp.web || 0,
                                            },
                                            {
                                              label: "Flower",
                                              value: comp.flower || 0,
                                            },
                                          ].map((row) => (
                                            <TableRow key={row.label}>
                                              <TableCell className="text-slate-600">
                                                {row.label}
                                              </TableCell>
                                              <TableCell className="font-bold text-slate-800">
                                                ${row.value.toFixed(4)}
                                              </TableCell>
                                            </TableRow>
                                          ))}
                                        </TableBody>
                                      </Table>
                                      <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50 border border-t-0 border-slate-200 rounded-b-xl">
                                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                                          Total
                                        </span>
                                        <span className="font-bold text-slate-800">
                                          ${comp.cost.toFixed(4)}
                                        </span>
                                      </div>
                                    </div>
                                  )}

                                  {/* Infrastructure → VM breakdown table */}
                                  {compKey === "infrastructure" && (
                                    <div
                                      className="px-5 py-3"
                                      style={{ paddingLeft: "6.5rem" }}
                                    >
                                      <Table
                                        aria-label="Infrastructure breakdown"
                                        removeWrapper
                                        classNames={{
                                          base: "rounded-xl border border-slate-200 overflow-hidden",
                                          th: "bg-slate-50 text-slate-400 text-xs font-semibold uppercase tracking-wider py-2.5 px-4",
                                          td: "py-3 px-4 text-sm",
                                          tr: "border-b border-slate-100 last:border-0",
                                        }}
                                      >
                                        <TableHeader>
                                          <TableColumn>Component</TableColumn>
                                          <TableColumn>Cost</TableColumn>
                                        </TableHeader>
                                        <TableBody>
                                          {[
                                            ...(comp.server_vm !== undefined &&
                                            comp.server_vm > 0
                                              ? [
                                                  {
                                                    label: "Server VM",
                                                    value: comp.server_vm,
                                                  },
                                                ]
                                              : []),
                                            {
                                              label: "SQL Database",
                                              value: comp.database_vm || 0,
                                            },
                                            {
                                              label: "Redis",
                                              value: comp.redis_vm || 0,
                                            },
                                            ...(comp.artifact_registry !==
                                              undefined &&
                                            comp.artifact_registry > 0
                                              ? [
                                                  {
                                                    label:
                                                      "Artifact Registry (Images)",
                                                    value:
                                                      comp.artifact_registry,
                                                  },
                                                ]
                                              : []),
                                            ...(comp.worker_pool_light !==
                                              undefined &&
                                            comp.worker_pool_light > 0
                                              ? [
                                                  {
                                                    label:
                                                      "Worker Pool (Light)",
                                                    value:
                                                      comp.worker_pool_light,
                                                  },
                                                ]
                                              : []),
                                            ...(comp.worker_pool_heavy !==
                                              undefined &&
                                            comp.worker_pool_heavy > 0
                                              ? [
                                                  {
                                                    label:
                                                      "Worker Pool (Heavy)",
                                                    value:
                                                      comp.worker_pool_heavy,
                                                  },
                                                ]
                                              : []),
                                            ...(comp.worker_pool_beat !==
                                              undefined &&
                                            comp.worker_pool_beat > 0
                                              ? [
                                                  {
                                                    label: "Worker Pool (Beat)",
                                                    value: comp.worker_pool_beat,
                                                  },
                                                ]
                                              : []),
                                          ].map((row) => (
                                            <TableRow key={row.label}>
                                              <TableCell className="text-slate-600">
                                                {row.label}
                                              </TableCell>
                                              <TableCell className="font-bold text-slate-800">
                                                ${row.value.toFixed(4)}
                                              </TableCell>
                                            </TableRow>
                                          ))}
                                        </TableBody>
                                      </Table>
                                      <div className="flex justify-between items-center px-4 py-2.5 bg-slate-50 border border-t-0 border-slate-200 rounded-b-xl">
                                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                                          Total
                                        </span>
                                        <span className="font-bold text-slate-800">
                                          ${comp.cost.toFixed(4)}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* User subtotal footer */}
                        <div
                          className="flex items-center justify-between pr-5 py-2.5 border-t border-slate-200 bg-slate-50"
                          style={{ paddingLeft: "3.5rem" }}
                        >
                          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                            User Total
                          </span>
                          <span className="text-sm font-bold text-slate-700">
                            ${user.cost.toFixed(4)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
