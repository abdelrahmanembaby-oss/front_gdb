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
} from "@heroui/react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { FaArrowLeft, FaFilter, FaMicrochip, FaMemory, FaHistory, FaTimes, FaExclamationCircle, FaServer, FaChevronRight, FaChevronDown, FaSearch } from "react-icons/fa";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../axios/Axios";
import type { JobPerformanceReportItem, JobPerformanceReportRequest, PaginatedJobPerformanceResponse, Job } from "../../types/api.types";

// Extended item to track nesting level
interface DisplayItem extends JobPerformanceReportItem {
  depth: number;
}

export default function DevPerformance() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobIdFromUrl = searchParams.get("jobId");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [expandedTasks, setExpandedTasks] = useState<Set<number>>(new Set());
  const [subtasksCache, setSubtasksCache] = useState<Record<number, JobPerformanceReportItem[]>>({});
  const [loadingSubtasks, setLoadingSubtasks] = useState<Set<number>>(new Set());
  
  // Date State (Defaults to last 7 days)
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  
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
    queryKey: ["job-performance-report", startDate, endDate, jobIdFromUrl, searchTerm, page, pageSize],
    queryFn: async () => {
      const payload: JobPerformanceReportRequest = {
        start_date: new Date(`${startDate}T00:00:00Z`).toISOString(),
        end_date: new Date(`${endDate}T23:59:59Z`).toISOString(),
        job_id: jobIdFromUrl ? Number(jobIdFromUrl) : undefined,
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

  const handleSearch = () => {
    setSearchTerm(searchInput);
    setPage(1);
  };

  // 🔹 Subtask Fetching Logic
  const fetchSubtasks = async (parentId: number) => {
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

  const toggleTask = (taskId: number) => {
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
    const items = reportData?.items || [];
    const flat: DisplayItem[] = [];

    const processItem = (item: JobPerformanceReportItem, depth: number) => {
      flat.push({ ...item, depth });
      if (expandedTasks.has(item.task_id)) {
        const children = subtasksCache[item.task_id] || [];
        children.forEach(child => processItem(child, depth + 1));
      }
    };

    items.forEach(rootItem => processItem(rootItem, 0));
    return flat;
  }, [reportData, expandedTasks, subtasksCache]);

  const stats = useMemo(() => {
    const items = reportData?.items || [];
    if (items.length === 0) return null;
    const validCpu = items.filter(i => i.cpu_efficiency !== null);
    const avgCpuEff = validCpu.reduce((acc, i) => acc + (i.cpu_efficiency || 0), 0) / (validCpu.length || 1);
    const validMem = items.filter(i => i.mem_efficiency !== null);
    const avgMemEff = validMem.reduce((acc, i) => acc + (i.mem_efficiency || 0), 0) / (validMem.length || 1);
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
                  placeholder="Tool name or Task ID..."
                  labelPlacement="outside"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  startContent={<FaSearch className="text-slate-400" />}
                  isClearable
                  onClear={() => {
                    setSearchInput("");
                    setSearchTerm("");
                  }}
                  classNames={{label: "text-xs font-semibold uppercase text-slate-500"}}
                />
              </div>
              <Input type="date" label="Start Date" labelPlacement="outside" aria-label="Start Date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-48" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} />
              <Input type="date" label="End Date" labelPlacement="outside" aria-label="End Date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-48" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} />
              <Select label="Hardware Tier" labelPlacement="outside" aria-label="Hardware Tier" placeholder="All Tiers" selectedKeys={jobIdFromUrl ? [jobIdFromUrl] : []} className="w-56" classNames={{label: "text-xs font-semibold uppercase text-slate-500"}} onSelectionChange={(keys) => {
                const selected = Array.from(keys)[0] as string;
                if (selected) searchParams.set("jobId", selected);
                else searchParams.delete("jobId");
                setSearchParams(searchParams);
                setPage(1);
              }}>
                {(jobs || []).map(j => <SelectItem key={j.id} textValue={j.name}>{j.name} ({j.cpu} vCPU, {j.memory_mib/1024}GB)</SelectItem>)}
              </Select>
              <Button color="primary" startContent={<FaFilter />} onPress={() => handleSearch()} isLoading={isFetching} className="font-semibold px-8">Apply Filters</Button>
              {jobIdFromUrl && <Button color="danger" variant="light" startContent={<FaTimes />} onPress={() => { searchParams.delete("jobId"); setSearchParams(searchParams); setPage(1); }}>Clear Filter</Button>}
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
              <TableColumn>Hardware Tier</TableColumn>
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
                        <div className="w-6 h-6 flex items-center justify-center">{item.depth > 0 && <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />}</div>
                      )}
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${item.depth === 0 ? 'text-slate-900' : 'text-slate-600 text-sm'}`}>{item.tool_name.replace(/_/g, ' ').toUpperCase()}</span>
                          {item.child_count > 0 && <Chip size="sm" variant="dot" color="primary" className="h-5 text-[9px]">{item.child_count} subtasks</Chip>}
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono mt-1">ID: {item.task_id}</span>
                        <span className="text-[10px] text-slate-500">{new Date(item.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <Chip size="sm" variant="flat" color={item.depth > 0 ? "default" : "secondary"} className="font-bold">{item.tier_name}</Chip>
                      <span className="text-[10px] text-slate-500 mt-1">{item.allocated_cpu} vCPU | {item.allocated_mem_mib / 1024} GB</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className={`font-semibold ${item.depth > 0 ? 'text-slate-600 text-sm' : 'text-slate-800'}`}>
                      {(item.duration_seconds / 60).toFixed(1)}m
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-4 min-w-[200px] py-2">
                      {/* CPU Section */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex justify-between items-center text-[10px] font-bold uppercase text-slate-500">
                          <span className="flex items-center gap-1.5">
                            <FaMicrochip className="text-blue-500" />
                            CPU Efficiency
                          </span>
                          <span className={item.cpu_efficiency && item.cpu_efficiency > 70 ? "text-success" : item.cpu_efficiency && item.cpu_efficiency > 30 ? "text-warning" : "text-danger"}>
                            {item.cpu_efficiency?.toFixed(1) || 0}%
                          </span>
                        </div>
                        <Progress 
                          value={item.cpu_efficiency || 0} 
                          color={item.cpu_efficiency && item.cpu_efficiency > 70 ? "success" : item.cpu_efficiency && item.cpu_efficiency > 30 ? "warning" : "danger"} 
                          size="sm" 
                          className="h-1.5" 
                        />
                        <div className="flex justify-between text-[9px] text-slate-400 font-mono tracking-tighter uppercase">
                          <span>Min: {item.cpu_min?.toFixed(1) || 0}%</span>
                          <span>Avg: {item.cpu_avg?.toFixed(1) || 0}%</span>
                          <span>Max: {item.cpu_max?.toFixed(1) || 0}%</span>
                        </div>
                      </div>

                      {/* RAM Section */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex justify-between items-center text-[10px] font-bold uppercase text-slate-500">
                          <span className="flex items-center gap-1.5">
                            <FaMemory className="text-amber-500" />
                            RAM Efficiency
                          </span>
                          <span className={item.mem_efficiency && item.mem_efficiency > 70 ? "text-success" : item.mem_efficiency && item.mem_efficiency > 30 ? "text-warning" : "text-danger"}>
                            {item.mem_efficiency?.toFixed(1) || 0}%
                          </span>
                        </div>
                        <Progress 
                          value={item.mem_efficiency || 0} 
                          color={item.mem_efficiency && item.mem_efficiency > 70 ? "success" : item.mem_efficiency && item.mem_efficiency > 30 ? "warning" : "danger"} 
                          size="sm" 
                          className="h-1.5" 
                        />
                        <div className="flex justify-between text-[9px] text-slate-400 font-mono tracking-tighter uppercase">
                          <span>Min: {item.mem_min_mib ? (item.mem_min_mib / 1024).toFixed(1) : 0}G</span>
                          <span>Avg: {item.mem_avg_mib ? (item.mem_avg_mib / 1024).toFixed(1) : 0}G</span>
                          <span>Max: {item.mem_max_mib ? (item.mem_max_mib / 1024).toFixed(1) : 0}G</span>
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
                    <div className="flex items-center gap-2 min-w-[120px]">
                      <Chip size="sm" color={item.status === "SUCCESS" ? "success" : "danger"} variant="solid" className="font-bold">{item.status}</Chip>
                      {item.error_message && (
                        <Popover placement="left" showArrow={true}>
                          <PopoverTrigger><Button isIconOnly size="sm" variant="light" color="danger" aria-label="Error info" className="w-6 h-6 rounded-full"><FaExclamationCircle size={14} /></Button></PopoverTrigger>
                          <PopoverContent><div className="px-1 py-2 max-w-[300px]"><div className="text-xs font-bold text-red-600 mb-1">Error</div><div className="text-[11px] text-slate-700 whitespace-pre-wrap">{item.error_message}</div></div></PopoverContent>
                        </Popover>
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
