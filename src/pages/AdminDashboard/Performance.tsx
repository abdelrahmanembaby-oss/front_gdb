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
  FaHome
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
          <CardBody className="p-6">
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex-1 min-w-[200px]">
                <Input
                  label="Search Tasks"
                  placeholder="ID or Name..."
                  labelPlacement="outside"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  startContent={<FaSearch className="text-slate-400" />}
                  isClearable
                  onClear={() => {
                    setSearchInput("");
                    updateParams({ q: null });
                  }}
                  classNames={{label: "text-xs font-semibold uppercase text-slate-500"}}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-500 tracking-tight">Quick Ranges</span>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg h-10 border border-slate-200">
                  <Button size="sm" variant="flat" className="h-full min-w-0 px-2.5 text-[10px] font-black bg-white shadow-sm hover:bg-slate-50" onPress={() => setDatePreset("24h")}>24H</Button>
                  <Button size="sm" variant="flat" className="h-full min-w-0 px-2.5 text-[10px] font-black bg-white shadow-sm hover:bg-slate-50" onPress={() => setDatePreset("7d")}>7D</Button>
                  <Button size="sm" variant="flat" className="h-full min-w-0 px-2.5 text-[10px] font-black bg-white shadow-sm hover:bg-slate-50" onPress={() => setDatePreset("1m")}>1M</Button>
                </div>
              </div>

              <Input type="date" label="Start Date" labelPlacement="outside" value={startFromUrl} onChange={(e) => updateParams({ start: e.target.value })} className="w-44" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} />
              <Input type="date" label="End Date" labelPlacement="outside" value={endFromUrl} onChange={(e) => updateParams({ end: e.target.value })} className="w-44" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} />
              
              <Select 
                label="Hardware Tier" 
                labelPlacement="outside" 
                placeholder="All Tiers" 
                selectedKeys={jobIdFromUrl ? [jobIdFromUrl] : []} 
                className="w-48" 
                classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} 
                onSelectionChange={(keys) => {
                  const selected = Array.from(keys)[0] as string;
                  updateParams({ jobId: selected || null });
                }}
              >
                {(jobs || []).map(j => <SelectItem key={String(j.id)} textValue={j.name}>{j.name} ({j.cpu} vCPU, {j.memory_mib/1024}GB)</SelectItem>)}
              </Select>

              <Select 
                label="Task Status" 
                labelPlacement="outside" 
                placeholder="All Status" 
                selectedKeys={[statusFromUrl]} 
                className="w-40" 
                classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} 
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
              
              <div className="flex items-center gap-2">
                <Button 
                  isIconOnly 
                  variant="flat" 
                  onPress={() => refetch()} 
                  isLoading={isFetching}
                  className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition-all active:scale-95 h-10 w-10"
                  title="Refresh Records"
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
                    title="Clear Filters"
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
          <Table aria-label="Performance table" removeWrapper classNames={{ th: "bg-slate-800 text-white font-bold uppercase text-[11px]", td: "py-4 text-slate-700" }}>
            <TableHeader>
              <TableColumn>Execution Details</TableColumn>
              <TableColumn>User</TableColumn>
              <TableColumn>Hardware Tier</TableColumn>
              <TableColumn>Data Footprint</TableColumn>
              <TableColumn>Task Message</TableColumn>
              <TableColumn>Tool Result</TableColumn>
              <TableColumn>Duration</TableColumn>
              <TableColumn>Utilization</TableColumn>
              <TableColumn>Cost</TableColumn>
              <TableColumn>Status</TableColumn>
            </TableHeader>
            <TableBody items={displayItems} emptyContent="No execution data found.">
              {(item) => (
                <TableRow key={`${item.task_id}-${item.depth}`} className={`border-b border-slate-100 last:border-0 ${item.depth > 0 ? 'bg-slate-50/50' : 'hover:bg-slate-50/30'}`}>
                  <TableCell>
                    <div className="flex items-start gap-3" style={{ paddingLeft: `${item.depth * 32}px` }}>
                      {item.child_count > 0 ? (
                        <Button isIconOnly size="sm" variant="light" aria-label={expandedTasks.has(item.task_id) ? "Collapse subtasks" : "Expand subtasks"} className="w-6 h-6 min-w-0" onPress={() => toggleTask(item.task_id)}>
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
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${item.depth === 0 ? 'text-slate-900' : 'text-slate-600 text-sm'}`}>
                            {item.tool_name.replace(/_/g, ' ').toUpperCase()}
                          </span>
                          {item.task_input && (
                            <Button
                              size="sm"
                              variant="flat"
                              color="primary"
                              className="h-5 min-w-0 px-1.5 bg-blue-50 text-blue-600 border border-blue-100"
                              onPress={() => {
                                setViewingTaskInput(item.task_input || null);
                                onInputModalOpen();
                              }}
                            >
                              <div className="flex items-center gap-1">
                                <FaList size={10} />
                                <span className="text-[9px] font-black tracking-tighter">INPUTS</span>
                              </div>
                            </Button>
                          )}
                          {item.escalated_from_id && (
                            <Chip size="sm" color="warning" variant="flat" className="h-4 text-[8px] font-black uppercase px-1">Auto-Escalated</Chip>
                          )}
                          <Tooltip 
                            content={item.tool_description || "No tool description available."} 
                            placement="top-start"
                            className="max-w-[300px]"
                          >
                            <div className="cursor-help">
                              <FaInfoCircle size={10} className="text-slate-400 hover:text-primary transition-colors" />
                            </div>
                          </Tooltip>
                          {item.child_count > 0 && <Chip size="sm" variant="dot" color="primary" className="h-5 text-[9px]">{item.child_count} subtasks</Chip>}
                        </div>
                        {item.intent && (
                          <span className="text-[10px] text-slate-500 italic mt-0.5 block max-w-[300px] whitespace-normal leading-normal" title={item.intent}>
                            {item.intent}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 font-mono mt-1">ID: {item.task_id}</span>
                        {item.trace_id && (
                          <div className="flex items-center gap-1.5 mt-0.5 group">
                            <span className="text-[9px] text-slate-300 font-mono tracking-tighter">TRACE: {item.trace_id.slice(0, 8)}...</span>
                            <Button 
                              isIconOnly 
                              size="sm" 
                              variant="light" 
                              className="w-4 h-4 min-w-0 p-0 text-slate-300 hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
                              onPress={() => {
                                navigator.clipboard.writeText(item.trace_id || "");
                                addToast({ title: "Trace ID Copied", color: "success", size: "sm" });
                              }}
                              title="Copy Full Trace ID"
                            >
                              <FaHistory size={8} />
                            </Button>
                          </div>
                        )}
                        <span className="text-[10px] text-slate-500">{new Date(item.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-slate-800">{item.user?.full_name || "Unknown User"}</span>
                      <span className="text-[10px] text-slate-400 font-mono">UID: {item.user?.id || "N/A"}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <Chip size="sm" variant="flat" color={item.depth > 0 ? "default" : "secondary"} className="font-bold">{item.tier_name}</Chip>
                      <span className="text-[10px] text-slate-500 mt-1">{formatAllocationLabel(item)}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 text-slate-700">
                        <FaDatabase className="text-blue-500 w-3" />
                        <span className="text-xs font-bold tracking-tight">{formatBytes(item.performance_metrics?.bytes_processed)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FaFileAlt className="text-slate-400 w-3" />
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold text-slate-500">{item.performance_metrics?.files_processed || 0} Files</span>
                          {item.io_metrics && (
                            <Popover placement="bottom-end" showArrow offset={15}>
                              <PopoverTrigger>
                                <Button 
                                  isIconOnly 
                                  size="sm" 
                                  variant="flat" 
                                  className="w-5 h-5 min-w-0 p-0 bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-all active:scale-95"
                                >
                                  <FaInfoCircle size={10} />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="p-0 border border-slate-200 shadow-2xl overflow-hidden w-[400px] bg-white rounded-xl">
                                <div className="bg-slate-900 px-5 py-4 flex justify-between items-center w-full">
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center border border-blue-500/30">
                                      <FaDatabase className="text-blue-400" size={14} />
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="text-white text-xs font-black uppercase tracking-widest leading-none">I/O Manifest</span>
                                      <span className="text-slate-400 text-[10px] font-mono mt-1 opacity-70">EXEC_ID: {item.external_id?.slice(0, 8)}...</span>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-tighter">Total Footprint</span>
                                    <span className="text-blue-400 font-mono text-sm font-black">{formatBytes(item.performance_metrics?.bytes_processed)}</span>
                                  </div>
                                </div>

                                <div className="max-h-[450px] overflow-y-auto custom-scrollbar w-full">
                                  {item.io_metrics.inputs?.length > 0 && (
                                    <div className="p-5 border-b border-slate-100 w-full">
                                      <div className="flex items-center gap-2 mb-4 w-full">
                                        <span className="px-2 py-0.5 rounded text-[9px] font-black bg-blue-100 text-blue-600 uppercase">Inputs</span>
                                        <div className="h-px flex-1 bg-slate-100" />
                                      </div>
                                      <div className="space-y-1 w-full">
                                        {item.io_metrics.inputs.map((f, i) => {
                                          const displayName = f.display_name || f.name;
                                          return (
                                          <div key={i} className="flex justify-between items-start gap-6 py-2 px-3 rounded-lg hover:bg-slate-50 group transition-colors w-full">
                                            <span className="text-[11px] text-slate-700 font-bold flex-1 min-w-0 break-all" title={displayName}>{displayName}</span>
                                            <span className="text-[10px] font-mono font-bold text-slate-400 group-hover:text-slate-900 whitespace-nowrap mt-0.5">{formatBytes(f.size_bytes)}</span>
                                          </div>
                                        )})}
                                      </div>
                                    </div>
                                  )}
                                  
                                  {item.io_metrics.outputs?.length > 0 && (
                                    <div className="p-5 bg-slate-50/30 w-full">
                                      <div className="flex items-center gap-2 mb-4 w-full">
                                        <span className="px-2 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-600 uppercase">Outputs</span>
                                        <div className="h-px flex-1 bg-slate-100" />
                                      </div>
                                      <div className="space-y-3 w-full">
                                        {item.io_metrics.outputs.map((f, i) => {
                                          const displayName = f.display_name || f.name;
                                          return (
                                          <div key={i} className="bg-white p-3 rounded-xl border border-slate-200/60 shadow-sm group hover:border-emerald-300 transition-all w-full">
                                            <div className="flex justify-between items-start gap-4 w-full">
                                              <span className="text-[11px] font-black text-slate-800 flex-1 min-w-0 break-all leading-tight" title={displayName}>{displayName}</span>
                                              <div className="text-right whitespace-nowrap">
                                                <span className="text-[10px] font-mono font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">{formatBytes(f.size_bytes)}</span>
                                              </div>
                                            </div>
                                            <div className="flex items-center gap-3 mt-2.5 w-full">
                                            <div className="flex items-center gap-1.5">
                                              <div className="w-1 h-1 rounded-full bg-slate-300" />
                                              <span className="text-[9px] font-black text-slate-400 uppercase">{f.file_format || 'data'}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">                                                <div className="w-1 h-1 rounded-full bg-slate-300" />
                                                <span className="text-[9px] text-slate-400 italic font-medium">{f.purpose}</span>
                                              </div>
                                            </div>
                                          </div>
                                        )})}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </PopoverContent>
                            </Popover>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {item.task_message ? (
                      <Popover placement="top-start" showArrow offset={12}>
                        <PopoverTrigger>
                          <button className="text-left max-w-[320px] group">
                            <span className="block text-xs font-medium text-slate-700 line-clamp-2 group-hover:text-slate-900 transition-colors">
                              {item.task_message}
                            </span>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="p-0 border border-slate-200 shadow-2xl overflow-hidden w-[420px] bg-white rounded-xl">
                          <div className="bg-slate-900 px-5 py-4 flex justify-between items-center w-full">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center border border-indigo-500/30">
                                <FaInfoCircle className="text-indigo-400" size={14} />
                              </div>
                              <div className="flex flex-col">
                                <span className="text-white text-xs font-black uppercase tracking-widest leading-none">Task Message</span>
                                <span className="text-slate-400 text-[10px] font-mono mt-1 opacity-70">EXEC_ID: {item.external_id?.slice(0, 8)}...</span>
                              </div>
                            </div>
                          </div>
                          <div className="p-4">
                            <p className="text-sm text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                              {item.task_message}
                            </p>
                          </div>
                        </PopoverContent>
                      </Popover>
                    ) : (
                      <span className="text-[10px] uppercase font-bold text-slate-300">None</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {item.task_result ? (
                      <Button
                        size="sm"
                        variant="flat"
                        color="secondary"
                        className="h-8 px-3 bg-indigo-50 text-indigo-700 border border-indigo-100 font-semibold"
                        onPress={() => {
                          setViewingTaskResult({
                            title: item.tool_name.replace(/_/g, " ").toUpperCase(),
                            payload: JSON.stringify(item.task_result, null, 2),
                          });
                          onResultModalOpen();
                        }}
                      >
                        View JSON
                      </Button>
                    ) : (
                      <span className="text-[10px] uppercase font-bold text-slate-300">None</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className={`font-semibold ${item.depth > 0 ? 'text-slate-600 text-sm' : 'text-slate-800'}`}>
                      {item.duration_seconds < 60 
                        ? `${item.duration_seconds.toFixed(1)}s`
                        : `${(item.duration_seconds / 60).toFixed(1)}m`
                      }
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-3 font-mono min-w-[140px]">
                      {/* Technical CPU */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-1">
                            <span className="text-slate-400 font-bold text-[9px] uppercase tracking-tighter">CPU</span>
                            <Tooltip
                              content={
                                <div className="max-w-[220px] text-[11px] leading-relaxed">
                                  {hasDedicatedAllocation(item) ? (
                                    <>
                                      <div>CPU usage is shown as percent of allocated vCPU.</div>
                                      <div className="mt-1">This task was allocated {item.allocated_cpu} vCPU.</div>
                                      <div className="mt-1">Raw process CPU can exceed 100% when multiple cores are used.</div>
                                    </>
                                  ) : (
                                    <div>This task ran on a shared executor, so dedicated CPU allocation is not available.</div>
                                  )}
                                </div>
                              }
                              placement="top"
                            >
                              <span className="text-slate-300 hover:text-slate-500 cursor-help">
                                <FaInfoCircle size={10} />
                              </span>
                            </Tooltip>
                          </div>
                          <div className="text-right">
                            <div className={`text-[11px] font-bold ${toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu) < 10 ? 'text-danger' : 'text-slate-700'}`}>
                              {hasDedicatedAllocation(item)
                                ? `${toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu).toFixed(1)}%`
                                : "N/A"}
                            </div>
                          </div>
                        </div>
                        <Progress 
                          size="sm"
                          value={Math.min(100, toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu))} 
                          color={getUtilizationColor(toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu))}
                          className="h-1"
                        />
                        <div className="text-[8px] text-slate-400 text-right uppercase font-bold tracking-tighter">
                          Peak: {hasDedicatedAllocation(item)
                            ? `${toCpuAllocationPercent(item.performance_metrics?.cpu_max, item.allocated_cpu).toFixed(0)}%`
                            : "N/A"}
                        </div>
                      </div>

                      {/* Technical RAM */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-start justify-between">
                          <span className="text-slate-400 font-bold text-[9px] uppercase tracking-tighter">RAM</span>
                          <div className="text-right">
                            <div className={`text-[11px] font-bold ${toMemAllocationPercent(item.performance_metrics?.mem_avg_mib, item.allocated_mem_mib) < 10 ? 'text-danger' : 'text-slate-700'}`}>
                              {hasDedicatedAllocation(item)
                                ? `${toMemAllocationPercent(item.performance_metrics?.mem_avg_mib, item.allocated_mem_mib).toFixed(1)}%`
                                : "N/A"}
                            </div>
                          </div>
                        </div>
                        <Progress 
                          size="sm"
                          value={Math.min(100, toMemAllocationPercent(item.performance_metrics?.mem_avg_mib, item.allocated_mem_mib))} 
                          color={getUtilizationColor(toMemAllocationPercent(item.performance_metrics?.mem_avg_mib, item.allocated_mem_mib))}
                          className="h-1"
                        />
                        <div className="text-[8px] text-slate-400 text-right uppercase font-bold tracking-tighter">
                          Peak: {hasDedicatedAllocation(item)
                            ? `${toMemAllocationPercent(item.performance_metrics?.mem_max_mib, item.allocated_mem_mib).toFixed(0)}%`
                            : "N/A"}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className={`font-bold ${item.depth === 0 ? 'text-emerald-600' : 'text-slate-600 text-sm'}`}>
                        {(() => {
                          const costValue = item.depth === 0 ? item.total_tree_cost : (item.estimated_cost ?? null);
                          if (costValue == null) return "N/A";
                          if (costValue === 0 && !hasDedicatedAllocation(item)) return "N/A";
                          return `$${costValue.toFixed(4)}`;
                        })()}
                      </span>
                      {item.depth === 0 && item.child_count > 0 && <span className="text-[9px] text-slate-400 uppercase font-semibold">Workflow Total</span>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 min-w-[120px]">
                        <Chip size="sm" color={item.status === "SUCCESS" ? "success" : "danger"} variant="solid" className="font-bold">{item.status}</Chip>
                        {(item.failure_code || item.error_message || item.error_details) && (
                          <Popover placement="left" showArrow={true}>
                            <PopoverTrigger>
                              <Button isIconOnly size="sm" variant="light" color="danger" aria-label="Error info" className="w-6 h-6 rounded-full">
                                <FaExclamationCircle size={14} />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent>
                              <div className="px-1 py-2 max-w-[420px] space-y-2">
                                <div className="text-xs font-bold text-red-600">Failure Details</div>
                                {item.failure_code && (
                                  <div className="text-[10px] font-bold text-red-500 uppercase tracking-widest">
                                    {item.failure_code}
                                  </div>
                                )}
                                {item.error_message && (
                                  <div className="text-[11px] text-slate-700 whitespace-pre-wrap">
                                    {item.error_message}
                                  </div>
                                )}
                                {item.error_details?.phase && (
                                  <div className="text-[11px] text-slate-600">
                                    <span className="font-semibold text-slate-800">Phase:</span> {item.error_details.phase}
                                  </div>
                                )}
                                {item.error_details?.error_type && (
                                  <div className="text-[11px] text-slate-600">
                                    <span className="font-semibold text-slate-800">Type:</span> {item.error_details.error_type}
                                  </div>
                                )}
                                {item.error_details?.oom_suspected && (
                                  <div className="text-[11px] font-semibold text-amber-700">
                                    OOM suspected
                                  </div>
                                )}
                                {formatCommand(item.error_details?.subprocess_cmd) && (
                                  <div className="space-y-1">
                                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Command</div>
                                    <div className="text-[11px] text-slate-700 whitespace-pre-wrap break-all font-mono">
                                      {formatCommand(item.error_details?.subprocess_cmd)}
                                    </div>
                                  </div>
                                )}
                                {item.error_details?.stderr_tail && (
                                  <div className="space-y-1">
                                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">stderr</div>
                                    <div className="text-[11px] text-slate-700 whitespace-pre-wrap break-all font-mono max-h-40 overflow-auto">
                                      {item.error_details.stderr_tail}
                                    </div>
                                  </div>
                                )}
                                {item.error_details?.traceback && (
                                  <div className="space-y-1">
                                    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Traceback</div>
                                    <div className="text-[11px] text-slate-700 whitespace-pre-wrap break-all font-mono max-h-48 overflow-auto">
                                      {item.error_details.traceback}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </PopoverContent>
                          </Popover>
                        )}
                      </div>
                      {item.failure_code && (
                        <span className="text-[9px] font-bold text-red-500 uppercase tracking-widest">{item.failure_code}</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {isFetching && <div className="p-8 space-y-4"><Skeleton className="h-12 w-full rounded-lg" /><Skeleton className="h-12 w-full rounded-lg" /></div>}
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
