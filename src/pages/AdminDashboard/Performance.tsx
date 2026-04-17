import {
  Button,
  Card,
  CardBody,
  Chip,
  Input,
  Progress,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Skeleton,
  Pagination,
  Popover,
  PopoverTrigger,
  PopoverContent,
  Select,
  SelectItem,
  Tooltip,
  Spinner,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
} from "@heroui/react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useState, useMemo, useEffect, useCallback } from "react";
import { 
  FaArrowLeft, 
  FaFilter, 
  FaMicrochip, 
  FaMemory, 
  FaHistory, 
  FaTimes, 
  FaExclamationCircle, 
  FaServer, 
  FaChevronRight, 
  FaChevronDown, 
  FaSearch,
  FaDatabase,
  FaFileAlt,
  FaInfoCircle,
  FaSync,
  FaCalendarAlt,
  FaList,
  FaCode,
  FaHome,
  FaCopy
} from "react-icons/fa";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CodeBlock } from "../../components/CodeBlock";
import api from "../../axios/Axios";
import type { JobPerformanceReportItem, JobPerformanceReportRequest, PaginatedJobPerformanceResponse, Job } from "../../types/api.types";
import { addToast } from "@heroui/react";

// Extended item to track nesting level
interface DisplayItem extends JobPerformanceReportItem {
  depth: number;
}

const formatBytes = (bytes?: number | null) => {
  if (bytes === undefined || bytes === null || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

const formatCommand = (cmd?: string[] | null) => {
  if (!cmd || cmd.length === 0) return null;
  return cmd.join(" ");
};

const toCpuAllocationPercent = (cpuPercent?: number | null, allocatedCpu?: number | null) => {
  if (cpuPercent == null || !allocatedCpu || allocatedCpu <= 0) return 0;
  return cpuPercent / allocatedCpu;
};

const toMemAllocationPercent = (memMib?: number | null, allocatedMemMib?: number | null) => {
  if (memMib == null || !allocatedMemMib || allocatedMemMib <= 0) return 0;
  return (memMib / allocatedMemMib) * 100;
};

const hasDedicatedAllocation = (item: Pick<JobPerformanceReportItem, "allocated_cpu" | "allocated_mem_mib">) =>
  item.allocated_cpu > 0 && item.allocated_mem_mib > 0;

const formatExecutorLabel = (executor?: string | null) => {
  if (!executor) return "Shared";
  return executor
    .split("_")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

const formatAllocationLabel = (item: Pick<JobPerformanceReportItem, "allocated_cpu" | "allocated_mem_mib" | "executor">) => {
  if (!hasDedicatedAllocation(item)) {
    return `${formatExecutorLabel(item.executor)} shared worker`;
  }
  return `${item.allocated_cpu} vCPU | ${item.allocated_mem_mib / 1024} GB`;
};

const getUtilizationColor = (percent: number) => {
  if (percent < 10) return "danger"; // Extreme under-utilization (over-paying)
  if (percent < 30) return "warning"; // Moderate under-utilization
  return "success"; // Healthy utilization
};

export default function DevPerformance() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  // 🔹 Sync State with URL Params
  const jobIdFromUrl = searchParams.get("jobId");
  const statusFromUrl = searchParams.get("status") || "all";
  const pageFromUrl = Number(searchParams.get("p")) || 1;
  const pageSizeFromUrl = Number(searchParams.get("ps")) || 20;
  const startFromUrl = searchParams.get("start") || (() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  })();
  const endFromUrl = searchParams.get("end") || new Date().toISOString().slice(0, 10);
  const searchFromUrl = searchParams.get("q") || "";

  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());
  const [subtasksCache, setSubtasksCache] = useState<Record<string, JobPerformanceReportItem[]>>({});
  const [loadingSubtasks, setLoadingSubtasks] = useState<Set<string>>(new Set());
  
  const { isOpen: isInputModalOpen, onOpen: onInputModalOpen, onClose: onInputModalClose } = useDisclosure();
  const [viewingTaskInput, setViewingTaskInput] = useState<{name: string, args: any} | null>(null);
  const { isOpen: isResultModalOpen, onOpen: onResultModalOpen, onClose: onResultModalClose } = useDisclosure();
  const [viewingTaskResult, setViewingTaskResult] = useState<{ title: string; payload: string } | null>(null);

  // UI-only local state for search input responsiveness
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  
  // Helper to update URL params and reset page
  const updateParams = useCallback((updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      if (val === null || val === "all" || val === "") next.delete(key);
      else next.set(key, val);
    });
    if (resetPage) next.delete("p");
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  // 🔹 Debounced Search Sync to URL
  useEffect(() => {
    const handler = setTimeout(() => {
      if (searchInput !== searchFromUrl) {
        updateParams({ q: searchInput || null });
      }
    }, 500);
    return () => clearTimeout(handler);
  }, [searchInput, searchFromUrl, updateParams]);

  // Sync search input if URL changes externally (e.g. back button)
  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  const setDatePreset = useCallback((preset: "24h" | "7d" | "1m") => {
    const end = new Date();
    const start = new Date();
    
    if (preset === "24h") {
      start.setDate(start.getDate() - 1);
    } else if (preset === "7d") {
      start.setDate(start.getDate() - 7);
    } else if (preset === "1m") {
      start.setDate(1); // 1st of current month
    }

    updateParams({
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10),
    });
  }, [updateParams]);

  const [isQueryEnabled] = useState(true);

  // Fetch Jobs for the dropdown
  const { data: jobs } = useQuery({
    queryKey: ["jobs-active"],
    queryFn: async () => {
      const res = await api.get<Job[]>("/admin/jobs", { params: { active_only: true } });
      return res.data;
    },
  });

  // Fetch Root Report
  const { data: reportData, isFetching, refetch } = useQuery({
    queryKey: ["job-performance-report", startFromUrl, endFromUrl, jobIdFromUrl, statusFromUrl, searchFromUrl, pageFromUrl, pageSizeFromUrl],
    queryFn: async () => {
      const payload: JobPerformanceReportRequest = {
        start_date: new Date(`${startFromUrl}T00:00:00Z`).toISOString(),
        end_date: new Date(`${endFromUrl}T23:59:59Z`).toISOString(),
        job_id: jobIdFromUrl ? Number(jobIdFromUrl) : undefined,
        status: statusFromUrl !== "all" ? statusFromUrl : undefined,
        search: searchFromUrl || undefined,
        page: pageFromUrl,
        page_size: pageSizeFromUrl,
      };
      const res = await api.post<PaginatedJobPerformanceResponse>("/admin/reports/performance", payload);
      return res.data;
    },
    enabled: isQueryEnabled,
    placeholderData: keepPreviousData,
  });

  // 🔹 Subtask Fetching Logic
  const fetchSubtasks = async (parentId: string) => {
    if (subtasksCache[parentId] || loadingSubtasks.has(parentId)) return;

    setLoadingSubtasks(prev => new Set(prev).add(parentId));
    try {
      const payload: JobPerformanceReportRequest = {
        start_date: new Date(`${startFromUrl}T00:00:00Z`).toISOString(),
        end_date: new Date(`${endFromUrl}T23:59:59Z`).toISOString(),
        parent_id: parentId,
        page: 1,
        page_size: 100
      };
      const res = await api.post<PaginatedJobPerformanceResponse>("/admin/reports/performance", payload);
      setSubtasksCache(prev => ({ ...prev, [parentId]: res.data.items }));
    } catch (err) {
      console.error("Failed to fetch subtasks:", err);
    } finally {
      setLoadingSubtasks(prev => {
        const next = new Set(prev);
        next.delete(parentId);
        return next;
      });
    }
  };

  const toggleTask = (taskId: string) => {
    setExpandedTasks(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
        fetchSubtasks(taskId);
      }
      return next;
    });
  };

  // 🔹 Compute Flat List for the Table
  const displayItems = useMemo(() => {
    const rawItems = reportData?.items || [];
    
    const escalatedIds = new Set(rawItems.filter(i => i.escalated_from_id).map(i => i.task_id));
    const retriesBySource: Record<string, JobPerformanceReportItem[]> = {};
    
    rawItems.forEach(item => {
      if (item.escalated_from_id) {
        if (!retriesBySource[item.escalated_from_id]) retriesBySource[item.escalated_from_id] = [];
        retriesBySource[item.escalated_from_id].push(item);
      }
    });

    const flat: DisplayItem[] = [];

    const processItem = (item: JobPerformanceReportItem, depth: number) => {
      flat.push({ ...item, depth });
      if (expandedTasks.has(item.task_id)) {
        const children = subtasksCache[item.task_id] || [];
        children.forEach(child => processItem(child, depth + 1));
      }
      const retries = retriesBySource[item.task_id] || [];
      retries.forEach(retry => {
        if (retry.task_id !== item.task_id) {
          processItem(retry, depth + 1);
        }
      });
    };

    rawItems.forEach(rootItem => {
      if (!escalatedIds.has(rootItem.task_id)) {
        processItem(rootItem, 0);
      }
    });

    return flat;
  }, [reportData, expandedTasks, subtasksCache]);

  const stats = useMemo(() => {
    const items = reportData?.items || [];
    if (items.length === 0) return null;
    
    const validCpu = items.filter(i => i.performance_metrics?.cpu_avg != null && i.allocated_cpu > 0);
    const avgCpuEff = validCpu.length > 0
      ? validCpu.reduce((acc, i) => {
          return acc + toCpuAllocationPercent(i.performance_metrics?.cpu_avg, i.allocated_cpu);
        }, 0) / validCpu.length
      : null;
    
    const validMem = items.filter(i => i.performance_metrics?.mem_avg_mib != null && i.allocated_mem_mib > 0);
    const avgMemEff = validMem.length > 0
      ? validMem.reduce((acc, i) => {
          const efficiency = toMemAllocationPercent(i.performance_metrics?.mem_avg_mib, i.allocated_mem_mib);
          return acc + efficiency;
        }, 0) / validMem.length
      : null;

    const successCount = items.filter(i => i.status === "SUCCESS").length;
    return {
      avgCpuEff, avgMemEff,
      totalJobs: reportData?.total || 0,
      successRate: (successCount / items.length) * 100
    };
  }, [reportData]);

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans">
      <title>Performance Report - GriidAi</title>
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
              <h1 className="text-3xl font-bold text-slate-800">Job Performance</h1>
              <p className="text-slate-600">Identify under-utilized resources and optimize hardware tiers.</p>
            </div>
          </div>
        </div>

        {/* Filters */}
        <Card className="border border-slate-200 shadow-sm">
          <CardBody className="p-4">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <Input
                  placeholder="Search by ID or Name..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  startContent={<FaSearch className="text-slate-400" />}
                  isClearable
                  onClear={() => {
                    setSearchInput("");
                    updateParams({ q: null });
                  }}
                  className="max-w-md"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                  <Button size="sm" variant="flat" className="h-8 min-w-0 px-3 text-[10px] font-black bg-white shadow-sm hover:bg-slate-50" onPress={() => setDatePreset("24h")}>24H</Button>
                  <Button size="sm" variant="flat" className="h-8 min-w-0 px-3 text-[10px] font-black bg-white shadow-sm hover:bg-slate-50" onPress={() => setDatePreset("7d")}>7D</Button>
                  <Button size="sm" variant="flat" className="h-8 min-w-0 px-3 text-[10px] font-black bg-white shadow-sm hover:bg-slate-50" onPress={() => setDatePreset("1m")}>1M</Button>
                </div>

                <Popover placement="bottom-end" showArrow>
                  <PopoverTrigger>
                    <Button 
                      variant="flat" 
                      startContent={<FaFilter size={12} />}
                      className="bg-white border border-slate-200 text-slate-700 h-10 font-bold"
                    >
                      Advanced Filters
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-4 w-80">
                    <div className="space-y-4">
                      <p className="text-sm font-bold border-b border-slate-100 pb-2">Filter Options</p>
                      
                      <div className="grid grid-cols-2 gap-2">
                        <Input type="date" label="Start Date" labelPlacement="outside" value={startFromUrl} onChange={(e) => updateParams({ start: e.target.value })} classNames={{label: "text-[10px] font-bold uppercase text-slate-500"}} />
                        <Input type="date" label="End Date" labelPlacement="outside" value={endFromUrl} onChange={(e) => updateParams({ end: e.target.value })} classNames={{label: "text-[10px] font-bold uppercase text-slate-500"}} />
                      </div>

                      <Select 
                        label="Hardware Tier" 
                        labelPlacement="outside" 
                        placeholder="All Tiers" 
                        selectedKeys={jobIdFromUrl ? [jobIdFromUrl] : []} 
                        classNames={{label: "text-[10px] font-bold uppercase text-slate-500"}} 
                        onSelectionChange={(keys) => {
                          const selected = Array.from(keys)[0] as string;
                          updateParams({ jobId: selected || null });
                        }}
                      >
                        {(jobs || []).map(j => (
                          <SelectItem key={String(j.id)} textValue={j.name}>
                            {j.name} ({j.cpu} vCPU, {j.memory_mib/1024}GB)
                          </SelectItem>
                        ))}
                      </Select>

                      <Select 
                        label="Task Status" 
                        labelPlacement="outside" 
                        placeholder="All Status" 
                        selectedKeys={[statusFromUrl]} 
                        classNames={{label: "text-[10px] font-bold uppercase text-slate-500"}} 
                        onSelectionChange={(keys) => {
                          const selected = Array.from(keys)[0] as string;
                          updateParams({ status: selected || null });
                        }}
                      >
                        <SelectItem key="all">All</SelectItem>
                        <SelectItem key="SUCCESS">Success</SelectItem>
                        <SelectItem key="FAILURE">Failure</SelectItem>
                        <SelectItem key="CANCELLED">Cancelled</SelectItem>
                      </Select>
                    </div>
                  </PopoverContent>
                </Popover>

                <Button 
                  isIconOnly 
                  variant="flat" 
                  onPress={() => refetch()} 
                  isLoading={isFetching}
                  className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition-all active:scale-95 h-10 w-10"
                >
                  <FaSync size={14} className={isFetching ? "animate-spin" : ""} />
                </Button>

                {(jobIdFromUrl || statusFromUrl !== "all" || searchFromUrl || searchParams.has("start") || searchParams.has("end")) && (
                  <Button 
                    isIconOnly
                    color="danger" 
                    variant="flat" 
                    onPress={() => { 
                      setSearchParams(new URLSearchParams()); 
                      setSearchInput("");
                    }}
                    className="h-10 w-10"
                  >
                    <FaTimes size={14} />
                  </Button>
                )}
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="border-l-4 border-l-blue-500 shadow-sm"><CardBody className="p-6">
              <p className="text-xs font-bold text-slate-500 uppercase">Total Executions</p>
              <p className="text-2xl font-bold">{stats.totalJobs}</p>
            </CardBody></Card>
            <Card className="border-l-4 border-l-green-500 shadow-sm"><CardBody className="p-6">
              <p className="text-xs font-bold text-slate-500 uppercase">Avg CPU Efficiency</p>
              <p className="text-2xl font-bold">{stats.avgCpuEff == null ? "N/A" : `${stats.avgCpuEff.toFixed(1)}%`}</p>
            </CardBody></Card>
            <Card className="border-l-4 border-l-amber-500 shadow-sm"><CardBody className="p-6">
              <p className="text-xs font-bold text-slate-500 uppercase">Avg RAM Efficiency</p>
              <p className="text-2xl font-bold">{stats.avgMemEff == null ? "N/A" : `${stats.avgMemEff.toFixed(1)}%`}</p>
            </CardBody></Card>
            <Card className="border-l-4 border-l-indigo-500 shadow-sm"><CardBody className="p-6">
              <p className="text-xs font-bold text-slate-500 uppercase">Success Rate</p>
              <p className="text-2xl font-bold">{stats.successRate.toFixed(1)}%</p>
            </CardBody></Card>
          </div>
        )}

        {/* Table */}
        <Card className="border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <Table
              aria-label="Performance table"
              removeWrapper
              className="min-w-full"
              classNames={{ th: "bg-slate-800 text-white font-bold uppercase text-[11px]", td: "py-4 text-slate-700" }}
            >
              <TableHeader>
                <TableColumn width={450}>Task & Context</TableColumn>
                <TableColumn width={180}>Resources & Cost</TableColumn>
                <TableColumn width={220}>Performance & I/O</TableColumn>
                <TableColumn width={120}>Duration</TableColumn>
                <TableColumn width={100} align="center">Inspect</TableColumn>
              </TableHeader>
              <TableBody items={displayItems} emptyContent="No execution data found.">
                {(item) => (
                  <TableRow key={`${item.task_id}-${item.depth}`} className={`border-b border-slate-100 last:border-0 ${item.depth > 0 ? 'bg-slate-50/50' : 'hover:bg-slate-50/30'}`}>
                    {/* COLUMN 1: TASK & CONTEXT */}
                    <TableCell>
                      <div className="flex items-start gap-3" style={{ paddingLeft: `${item.depth * 24}px` }}>
                        {item.child_count > 0 ? (
                          <Button isIconOnly size="sm" variant="light" className="w-6 h-6 min-w-0" onPress={() => toggleTask(item.task_id)}>
                            {expandedTasks.has(item.task_id) ? <FaChevronDown size={12} className="text-primary" /> : <FaChevronRight size={12} />}
                          </Button>
                        ) : (
                          <div className="w-6 h-6 flex items-center justify-center">
                            {item.depth > 0 && (
                              item.escalated_from_id ? (
                                <span className="text-warning-500 font-black text-lg">↳</span>
                              ) : (
                                <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                              )
                            )}
                          </div>
                        )}
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-bold truncate ${item.depth === 0 ? 'text-slate-900' : 'text-slate-600 text-sm'}`}>
                              {item.tool_name.replace(/_/g, ' ').toUpperCase()}
                            </span>

                            <Chip size="sm" color={item.status === "SUCCESS" ? "success" : "danger"} variant="flat" className="h-5 text-[9px] font-bold">
                              {item.status}
                            </Chip>

                            <Popover placement="top">
                              <PopoverTrigger>
                                <Button isIconOnly size="sm" variant="light" className="h-5 w-5 min-w-0 p-0 text-slate-400 hover:text-slate-600 transition-colors">
                                  <FaInfoCircle size={10} />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="p-3 w-64">
                                <div className="space-y-2">
                                  <p className="text-xs font-bold text-slate-800 border-b pb-1">Tool Description</p>
                                  <p className="text-[10px] text-slate-600 italic leading-normal">
                                    {item.tool_description || "No description available for this tool."}
                                  </p>
                                </div>
                              </PopoverContent>
                            </Popover>

                            {item.escalated_from_id && (
                              <Chip size="sm" color="warning" variant="flat" className="h-4 text-[8px] font-black uppercase px-1">Auto-Escalated</Chip>
                            )}
                            {item.child_count > 0 && <Chip size="sm" variant="dot" color="primary" className="h-5 text-[9px]">{item.child_count} subtasks</Chip>}
                            </div>

                            {item.intent && (
                            <span className="text-[10px] text-slate-500 italic mt-0.5 truncate max-w-[350px]" title={item.intent}>
                              {item.intent}
                            </span>
                            )}

                            <div className="flex flex-col mt-1 gap-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-slate-600">{item.user?.full_name || "Unknown User"}</span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <div className="flex items-center gap-1 group/taskid">
                                  <span className="text-[9px] text-slate-400 font-mono uppercase tracking-tighter">ID: {item.task_id.slice(0, 8)}...</span>
                                  <Button 
                                    isIconOnly 
                                    size="sm" 
                                    variant="light" 
                                    className="w-3 h-3 min-w-0 p-0 text-slate-300 hover:text-primary opacity-0 group-hover/taskid:opacity-100 transition-opacity"
                                    onPress={() => {
                                      navigator.clipboard.writeText(item.task_id || "");
                                      addToast({ title: "Task ID Copied", color: "success", size: "sm" });
                                    }}
                                  >
                                    <FaCopy size={8} />
                                  </Button>
                                </div>
                                <span className="text-[9px] text-slate-400 group/trace flex items-center gap-1">
                                  <span className="font-mono uppercase tracking-tighter opacity-60">Trace: {item.trace_id?.slice(0, 8)}...</span>
                                  {item.trace_id && (
                                    <Button 
                                      isIconOnly 
                                      size="sm" 
                                      variant="light" 
                                      className="w-3 h-3 min-w-0 p-0 text-slate-300 hover:text-primary opacity-0 group-hover/trace:opacity-100 transition-opacity"
                                      onPress={() => {
                                        navigator.clipboard.writeText(item.trace_id || "");
                                        addToast({ title: "Trace ID Copied", color: "success", size: "sm" });
                                      }}
                                    >
                                      <FaCopy size={8} />
                                    </Button>
                                  )}
                                </span>
                                <span className="text-[9px] text-slate-400">•</span>
                                <span className="text-[9px] text-slate-400">{new Date(item.created_at).toLocaleString()}</span>
                              </div>
                            </div>
                            </div>

                      </div>
                    </TableCell>

                    {/* COLUMN 2: RESOURCES & COST */}
                    <TableCell>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <FaServer size={10} className="text-slate-400" />
                          <span className="text-xs font-bold text-slate-800">{item.tier_name}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-bold text-emerald-600">
                            {(() => {
                              const costValue = item.depth === 0 ? item.total_tree_cost : (item.estimated_cost ?? null);
                              if (costValue == null || (costValue === 0 && !hasDedicatedAllocation(item))) return "$0.0000";
                              return `$${costValue.toFixed(4)}`;
                            })()}
                          </span>
                          <Tooltip content={formatAllocationLabel(item)}>
                            <div className="text-[9px] text-slate-400 border border-slate-200 px-1 rounded cursor-help">Specs</div>
                          </Tooltip>
                        </div>
                      </div>
                    </TableCell>

                    {/* COLUMN 3: PERFORMANCE & I/O */}
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col gap-1.5 flex-1 min-w-[100px]">
                          <Tooltip content={`CPU: ${toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu).toFixed(1)}% avg / Peak: ${toCpuAllocationPercent(item.performance_metrics?.cpu_max, item.allocated_cpu).toFixed(0)}%`}>
                            <Progress 
                              size="sm"
                              value={Math.min(100, toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu))} 
                              color={getUtilizationColor(toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu))}
                              className="h-1"
                            />
                          </Tooltip>
                          <Tooltip content={`RAM: ${toMemAllocationPercent(item.performance_metrics?.mem_avg_mib, item.allocated_mem_mib).toFixed(1)}% avg / Peak: ${toMemAllocationPercent(item.performance_metrics?.mem_max_mib, item.allocated_mem_mib).toFixed(0)}%`}>
                            <Progress 
                              size="sm"
                              value={Math.min(100, toMemAllocationPercent(item.performance_metrics?.mem_avg_mib, item.allocated_mem_mib))} 
                              color={getUtilizationColor(toMemAllocationPercent(item.performance_metrics?.mem_avg_mib, item.allocated_mem_mib))}
                              className="h-1"
                            />
                          </Tooltip>
                        </div>

                        <div className="flex flex-col items-center">
                          {item.io_metrics ? (
                            <Popover placement="left" showArrow offset={15}>
                              <PopoverTrigger>
                                <Button isIconOnly size="sm" variant="flat" className="w-8 h-8 bg-blue-50 text-blue-500 border border-blue-100">
                                  <FaDatabase size={12} />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="p-0 border border-slate-200 shadow-2xl overflow-hidden w-[400px] bg-white rounded-xl">
                                <div className="bg-slate-900 px-5 py-4 flex justify-between items-center w-full">
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center border border-blue-500/30">
                                      <FaDatabase className="text-blue-400" size={14} />
                                    </div>
                                    <span className="text-white text-xs font-black uppercase tracking-widest leading-none">I/O Manifest</span>
                                  </div>
                                  <div className="text-right">
                                    <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-tighter">Total Footprint</span>
                                    <span className="text-blue-400 font-mono text-sm font-black">{formatBytes(item.performance_metrics?.bytes_processed)}</span>
                                  </div>
                                </div>

                                <div className="max-h-[400px] overflow-y-auto custom-scrollbar w-full">
                                  {item.io_metrics.inputs?.length > 0 && (
                                    <div className="p-4 border-b border-slate-100 w-full">
                                      <div className="flex items-center gap-2 mb-3 w-full">
                                        <span className="px-2 py-0.5 rounded text-[9px] font-black bg-blue-100 text-blue-600 uppercase">Inputs ({item.io_metrics.inputs.length})</span>
                                        <div className="h-px flex-1 bg-slate-100" />
                                      </div>
                                      <div className="space-y-1 w-full">
                                        {item.io_metrics.inputs.map((f, i) => (
                                          <div key={i} className="flex justify-between items-start gap-4 py-1.5 px-2 rounded-lg hover:bg-slate-50 group transition-colors w-full">
                                            <span className="text-[11px] text-slate-700 font-bold flex-1 min-w-0 break-all">{f.display_name || f.name}</span>
                                            <span className="text-[10px] font-mono font-bold text-slate-400 group-hover:text-slate-900 whitespace-nowrap">{formatBytes(f.size_bytes)}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  
                                  {item.io_metrics.outputs?.length > 0 && (
                                    <div className="p-4 bg-slate-50/30 w-full">
                                      <div className="flex items-center gap-2 mb-3 w-full">
                                        <span className="px-2 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-600 uppercase">Outputs ({item.io_metrics.outputs.length})</span>
                                        <div className="h-px flex-1 bg-slate-100" />
                                      </div>
                                      <div className="space-y-2 w-full">
                                        {item.io_metrics.outputs.map((f, i) => (
                                          <div key={i} className="bg-white p-2.5 rounded-xl border border-slate-200/60 shadow-sm group hover:border-emerald-300 transition-all w-full">
                                            <div className="flex justify-between items-start gap-3 w-full">
                                              <span className="text-[11px] font-black text-slate-800 flex-1 min-w-0 break-all leading-tight">{f.display_name || f.name}</span>
                                              <span className="text-[10px] font-mono font-black text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">{formatBytes(f.size_bytes)}</span>
                                            </div>
                                            <div className="flex items-center gap-2 mt-2 w-full">
                                              <span className="text-[9px] font-black text-slate-400 uppercase">{f.file_format || 'data'}</span>
                                              <span className="text-[9px] text-slate-300">•</span>
                                              <span className="text-[9px] text-slate-400 italic font-medium">{f.purpose}</span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </PopoverContent>
                            </Popover>
                          ) : (
                            <div className="w-8 h-8 flex items-center justify-center text-slate-200">
                              <FaDatabase size={12} />
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* COLUMN 4: DURATION */}
                    <TableCell>
                      <div className="flex flex-col">
                        <span className={`font-bold ${item.depth > 0 ? 'text-slate-600 text-sm' : 'text-slate-800'}`}>
                          {item.duration_seconds < 60 
                            ? `${item.duration_seconds.toFixed(1)}s`
                            : `${(item.duration_seconds / 60).toFixed(1)}m`
                          }
                        </span>
                      </div>
                    </TableCell>

                    {/* COLUMN 5: INSPECT */}
                    <TableCell>
                      <div className="flex items-center justify-center gap-2">
                        <Button 
                          isIconOnly 
                          size="sm" 
                          variant="flat"
                          color="primary"
                          onPress={() => {
                            setViewingTaskInput(item.task_input || { name: item.tool_name, args: {} });
                            onInputModalOpen();
                          }}
                        >
                          <FaList size={12} />
                        </Button>
                        <Button 
                          isIconOnly 
                          size="sm" 
                          variant="flat"
                          color="secondary"
                          isDisabled={!item.task_result}
                          onPress={() => {
                            setViewingTaskResult({
                              title: item.tool_name.replace(/_/g, " ").toUpperCase(),
                              payload: JSON.stringify(item.task_result, null, 2),
                            });
                            onResultModalOpen();
                          }}
                        >
                          <FaCode size={12} />
                        </Button>

                        {(item.failure_code || item.error_message) && (
                          <Popover placement="left" showArrow>
                            <PopoverTrigger>
                              <Button isIconOnly size="sm" variant="light" color="danger">
                                <FaExclamationCircle size={14} />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="p-3 w-80">
                               <div className="space-y-2">
                                 <p className="text-xs font-bold text-red-600 border-b border-red-50 pb-1 uppercase tracking-tight">Failure Details</p>
                                 <p className="text-[10px] font-black text-red-500 uppercase">{item.failure_code}</p>
                                 <p className="text-[11px] text-slate-700 max-h-40 overflow-auto whitespace-pre-wrap leading-tight">{item.error_message}</p>
                               </div>
                            </PopoverContent>
                          </Popover>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>

          {isFetching && <div className="p-8 space-y-4"><Skeleton className="h-12 w-full rounded-lg" /><Skeleton className="h-12 w-full rounded-lg" /></div>}
          </div>
        </Card>

        {/* Pagination */}
        {reportData && reportData.total > pageSizeFromUrl && (
          <div className="mt-8 flex justify-center">
            <Pagination total={Math.ceil(reportData.total / pageSizeFromUrl)} page={pageFromUrl} showControls aria-label="Pagination" onChange={(p) => updateParams({ p: String(p) }, false)} />
          </div>
        )}

        {/* Task Inputs Modal */}
        <Modal
          isOpen={isInputModalOpen}
          onClose={onInputModalClose}
          size="2xl"
          scrollBehavior="inside"
          backdrop="blur"
          classNames={{
            base: "border border-slate-200 shadow-2xl rounded-2xl",
            header: "border-b border-slate-100 bg-slate-50/50",
            footer: "border-t border-slate-100 bg-slate-50/50"
          }}
        >
          <ModalContent>
            {(onClose) => (
              <>
                <ModalHeader className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 text-primary">
                    <FaList />
                    <span className="text-lg font-black uppercase tracking-tight">Task Inputs</span>
                  </div>
                  <p className="text-xs text-slate-500 font-normal">Review the input arguments this task was called with.</p>
                </ModalHeader>
                <ModalBody className="py-6">
                  {viewingTaskInput && (
                    <div className="space-y-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-slate-100 rounded-lg">
                          <FaCode className="text-slate-600" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Tool</span>
                          <span className="text-lg font-black text-slate-800 font-mono">{viewingTaskInput.name}</span>
                        </div>
                      </div>

                      <div className="space-y-4">
                        {Object.entries(viewingTaskInput.args).map(([key, value]) => {
                          const isCode = key === "code" || (typeof value === "string" && value.includes("\n") && value.length > 80);
                          const lang = key === "code" ? "python" : "json";
                          return (
                            <div key={key} className="space-y-1">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{key}</span>
                              {isCode ? (
                                <CodeBlock
                                  code={String(value)}
                                  language={lang}
                                  className="rounded-xl text-[12px]"
                                />
                              ) : (
                                <div className="bg-slate-900 rounded-lg px-4 py-2.5 overflow-auto custom-scrollbar border border-slate-800">
                                  <pre className="text-[12px] font-mono text-blue-300 leading-relaxed whitespace-pre-wrap">
                                    {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
                                  </pre>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </ModalBody>
                <ModalFooter>
                  <Button color="primary" variant="flat" onPress={onClose} className="font-bold">
                    Done
                  </Button>
                </ModalFooter>
              </>
            )}
          </ModalContent>
        </Modal>

        <Modal
          isOpen={isResultModalOpen}
          onClose={onResultModalClose}
          size="4xl"
          scrollBehavior="inside"
          backdrop="blur"
          classNames={{
            base: "border border-slate-200 shadow-2xl rounded-2xl",
            header: "border-b border-slate-100 bg-slate-50/50",
            footer: "border-t border-slate-100 bg-slate-50/50"
          }}
        >
          <ModalContent>
            {(onClose) => (
              <>
                <ModalHeader className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 text-primary">
                    <FaCode />
                    <span className="text-lg font-black uppercase tracking-tight">Tool Result</span>
                  </div>
                  <p className="text-xs text-slate-500 font-normal">
                    Full raw payload, including message, payload, artifacts, and any nested result data.
                  </p>
                </ModalHeader>
                <ModalBody className="py-6">
                  {viewingTaskResult && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-slate-100 rounded-lg">
                          <FaFileAlt className="text-slate-600" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Tool</span>
                          <span className="text-lg font-black text-slate-800 font-mono">{viewingTaskResult.title}</span>
                        </div>
                      </div>

                      <div className="bg-slate-900 rounded-xl p-2 overflow-hidden border border-slate-800">
                        <CodeBlock
                          code={viewingTaskResult.payload}
                          language="json"
                          className="rounded-xl text-[12px]"
                        />
                      </div>
                    </div>
                  )}
                </ModalBody>
                <ModalFooter>
                  <Button color="primary" variant="flat" onPress={onClose} className="font-bold">
                    Done
                  </Button>
                </ModalFooter>
              </>
            )}
          </ModalContent>
        </Modal>
      </div>
    </div>
  );
}
