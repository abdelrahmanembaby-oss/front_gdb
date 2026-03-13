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
} from "@heroui/react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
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
  FaLevelUpAlt
} from "react-icons/fa";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../axios/Axios";
import type { JobPerformanceReportItem, JobPerformanceReportRequest, PaginatedJobPerformanceResponse, Job } from "../../types/api.types";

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

export default function DevPerformance() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobIdFromUrl = searchParams.get("jobId");
  const statusFromUrl = searchParams.get("status") || "all";

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());
  const [subtasksCache, setSubtasksCache] = useState<Record<string, JobPerformanceReportItem[]>>({});
  const [loadingSubtasks, setLoadingSubtasks] = useState<Set<string>>(new Set());
  
  // Date State (Defaults to last 7 days)
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  
  // 🔹 Debounced Search Effect
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchTerm(searchInput);
      setPage(1);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const [isQueryEnabled, setIsQueryEnabled] = useState(true);

  // Fetch Jobs for the dropdown
  const { data: jobs } = useQuery({
    queryKey: ["jobs-active"],
    queryFn: async () => {
      const res = await api.get<Job[]>("/dev/jobs", { params: { active_only: true } });
      return res.data;
    },
  });

  // Fetch Root Report
  const { data: reportData, isFetching, refetch } = useQuery({
    queryKey: ["job-performance-report", startDate, endDate, jobIdFromUrl, statusFromUrl, searchTerm, page, pageSize],
    queryFn: async () => {
      const payload: JobPerformanceReportRequest = {
        start_date: new Date(`${startDate}T00:00:00Z`).toISOString(),
        end_date: new Date(`${endDate}T23:59:59Z`).toISOString(),
        job_id: jobIdFromUrl ? Number(jobIdFromUrl) : undefined,
        status: statusFromUrl !== "all" ? statusFromUrl : undefined,
        search: searchTerm || undefined,
        page,
        page_size: pageSize,
      };
      const res = await api.post<PaginatedJobPerformanceResponse>("/dev/reports/performance", payload);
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
        start_date: new Date(`${startDate}T00:00:00Z`).toISOString(),
        end_date: new Date(`${endDate}T23:59:59Z`).toISOString(),
        parent_id: parentId,
        page: 1,
        page_size: 100
      };
      const res = await api.post<PaginatedJobPerformanceResponse>("/dev/reports/performance", payload);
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
    
    // 1. Identify "Retries" (tasks that are escalations of others in the same list)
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
      
      // A. Show normal subtasks
      if (expandedTasks.has(item.task_id)) {
        const children = subtasksCache[item.task_id] || [];
        children.forEach(child => processItem(child, depth + 1));
      }

      // B. Show Virtual "Escalation" Thread (Auto-expand escalations for visibility)
      const retries = retriesBySource[item.task_id] || [];
      retries.forEach(retry => {
        // Only nest if it's not already in the tree (prevent loops)
        if (retry.task_id !== item.task_id) {
          processItem(retry, depth + 1);
        }
      });
    };

    // 2. Only start processing from non-escalated items (the sources)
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
    const avgCpuEff = validCpu.reduce((acc, i) => {
      return acc + toCpuAllocationPercent(i.performance_metrics?.cpu_avg, i.allocated_cpu);
    }, 0) / (validCpu.length || 1);
    
    const validMem = items.filter(i => i.performance_metrics?.mem_avg_mib != null);
    const avgMemEff = validMem.reduce((acc, i) => {
        const usage = i.performance_metrics?.mem_avg_mib || 0;
        const efficiency = (usage / i.allocated_mem_mib) * 100;
        return acc + efficiency;
    }, 0) / (validMem.length || 1);

    const successCount = items.filter(i => i.status === "SUCCESS").length;
    return {
      avgCpuEff, avgMemEff,
      totalJobs: reportData?.total || 0,
      successRate: (successCount / items.length) * 100
    };
  }, [reportData]);

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans">
      <title>Performance Report - GriidAI</title>
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button startContent={<FaArrowLeft />} variant="flat" aria-label="Back" onPress={() => navigate("/devdashboard")}>Back</Button>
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
                    setSearchTerm("");
                  }}
                  classNames={{label: "text-xs font-semibold uppercase text-slate-500"}}
                />
              </div>
              <Input type="date" label="Start Date" labelPlacement="outside" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-44" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} />
              <Input type="date" label="End Date" labelPlacement="outside" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-44" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} />
              <Select label="Hardware Tier" labelPlacement="outside" placeholder="All Tiers" selectedKeys={jobIdFromUrl ? [jobIdFromUrl] : []} className="w-48" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} onSelectionChange={(keys) => {
                const selected = Array.from(keys)[0] as string;
                if (selected) searchParams.set("jobId", selected);
                else searchParams.delete("jobId");
                setSearchParams(searchParams);
                setPage(page); // keep page
              }}>
                {(jobs || []).map(j => <SelectItem key={j.id} textValue={j.name}>{j.name} ({j.cpu} vCPU, {j.memory_mib/1024}GB)</SelectItem>)}
              </Select>

              <Select label="Task Status" labelPlacement="outside" placeholder="All Status" selectedKeys={[statusFromUrl]} className="w-40" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} onSelectionChange={(keys) => {
                const selected = Array.from(keys)[0] as string;
                if (selected && selected !== "all") searchParams.set("status", selected);
                else searchParams.delete("status");
                setSearchParams(searchParams);
                setPage(1);
              }}>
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
                {(jobIdFromUrl || statusFromUrl !== "all") && (
                  <Button 
                    isIconOnly
                    color="danger" 
                    variant="flat" 
                    onPress={() => { 
                      searchParams.delete("jobId"); 
                      searchParams.delete("status"); 
                      setSearchParams(searchParams); 
                      setPage(1); 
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
              <p className="text-2xl font-bold">{stats.avgCpuEff.toFixed(1)}%</p>
            </CardBody></Card>
            <Card className="border-l-4 border-l-amber-500 shadow-sm"><CardBody className="p-6">
              <p className="text-xs font-bold text-slate-500 uppercase">Avg RAM Efficiency</p>
              <p className="text-2xl font-bold">{stats.avgMemEff.toFixed(1)}%</p>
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
                      <span className="text-[10px] text-slate-500 mt-1">{item.allocated_cpu} vCPU | {item.allocated_mem_mib / 1024} GB</span>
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
                                {/* Clean Audit Header */}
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
                                  {/* Inputs Section */}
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
                                  
                                  {/* Outputs Section */}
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
                    <span className={`font-semibold ${item.depth > 0 ? 'text-slate-600 text-sm' : 'text-slate-800'}`}>
                      {item.duration_seconds < 60 
                        ? `${item.duration_seconds.toFixed(1)}s`
                        : `${(item.duration_seconds / 60).toFixed(1)}m`
                      }
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-2 font-mono">
                      {/* Technical CPU */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400 font-bold text-[9px] uppercase tracking-tighter">CPU</span>
                          <Tooltip
                            content={
                              <div className="max-w-[220px] text-[11px] leading-relaxed">
                                <div>CPU usage is shown as percent of allocated vCPU.</div>
                                <div className="mt-1">This task was allocated {item.allocated_cpu} vCPU.</div>
                                <div className="mt-1">Raw process CPU can exceed 100% when multiple cores are used.</div>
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
                          <div className="text-[12px] font-bold text-slate-700">
                            {toCpuAllocationPercent(item.performance_metrics?.cpu_avg, item.allocated_cpu).toFixed(1)}%
                          </div>
                          <div className="text-[10px] text-slate-500 whitespace-nowrap">
                            min {toCpuAllocationPercent(item.performance_metrics?.cpu_min, item.allocated_cpu).toFixed(0)} – max {toCpuAllocationPercent(item.performance_metrics?.cpu_max, item.allocated_cpu).toFixed(0)}%
                          </div>
                        </div>
                      </div>
                      {/* Technical RAM */}
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-slate-400 font-bold text-[9px] uppercase tracking-tighter">RAM</span>
                        <div className="text-right">
                          <div className="text-[12px] font-bold text-slate-700">
                            {((item.performance_metrics?.mem_avg_mib || 0) / item.allocated_mem_mib * 100).toFixed(1)}%
                          </div>
                          <div className="text-[10px] text-slate-500 whitespace-nowrap">
                            min {((item.performance_metrics?.mem_min_mib || 0) / item.allocated_mem_mib * 100).toFixed(0)} – max {((item.performance_metrics?.mem_max_mib || 0) / item.allocated_mem_mib * 100).toFixed(0)}%
                          </div>
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className={`font-bold ${item.depth === 0 ? 'text-emerald-600' : 'text-slate-600 text-sm'}`}>
                        ${(item.depth === 0 ? item.total_tree_cost : (item.estimated_cost || 0)).toFixed(4)}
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
        {reportData && reportData.total > pageSize && (
          <div className="mt-8 flex justify-center">
            <Pagination total={Math.ceil(reportData.total / pageSize)} page={page} showControls aria-label="Pagination" onChange={(p) => setPage(p)} />
          </div>
        )}
      </div>
    </div>
  );
}
