import { Button, Card, CardBody, Skeleton, Table, TableHeader, TableColumn, TableBody, TableRow, TableCell, Chip, Tabs, Tab } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { FaArrowLeft, FaHome, FaMap, FaCalculator, FaChartBar, FaUser, FaLayerGroup, FaThLarge } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { 
    BarChart, 
    Bar, 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    Tooltip, 
    ResponsiveContainer,
    Cell
} from "recharts";
import api from "../../axios/Axios";

interface DailyUsage {
    usage_date: string;
    total_quantity: number;
    resource_type: string;
}

interface UserUsage {
    user_id: string;
    email: string;
    total_quantity: number;
    resource_type: string;
}

const RESOURCE_CONFIG: Record<string, { 
    label: string; 
    icon: any; 
    color: "primary" | "secondary" | "success" | "warning" | "danger" | "default";
    chartColor: string;
    chartBg: string;
    costPerUnit: number;
    description: string;
}> = {
    "MAPBOX_TILE": {
        label: "Mapbox",
        icon: <FaMap />,
        color: "primary",
        chartColor: "#3b82f6",
        chartBg: "#93c5fd",
        costPerUnit: 0.00025, // $0.25 per 1000
        description: "Standard Mapbox base map tiles"
    },
    "VECTOR_TILE": {
        label: "Vector Tiles",
        icon: <FaLayerGroup />,
        color: "secondary",
        chartColor: "#9333ea",
        chartBg: "#d8b4fe",
        costPerUnit: 0.00010, // $0.10 per 1000 (Internal)
        description: "Internal PMTiles and dynamic vector layers"
    },
    "RASTER_TILE": {
        label: "Raster Tiles",
        icon: <FaThLarge />,
        color: "success",
        chartColor: "#16a34a",
        chartBg: "#86efac",
        costPerUnit: 0.00050, // $0.50 per 1000 (Heavier compute)
        description: "Cloud Optimized GeoTIFF (COG) serving"
    }
};

export default function MapUsageReport() {
    const navigate = useNavigate();
    const [activeType, setActiveType] = useState<string>("MAPBOX_TILE");
    const config = RESOURCE_CONFIG[activeType];

    const { data: dailyData, isLoading: dailyLoading } = useQuery({
        queryKey: ["usage-summary-daily", activeType],
        queryFn: async () => {
            const res = await api.get<DailyUsage[]>("/metrics/summary/daily", {
                params: { resource_type: activeType, days: 14 }
            });
            // Chronological order for trend
            return res.data.reverse();
        }
    });

    const { data: userData, isLoading: userLoading } = useQuery({
        queryKey: ["usage-summary-users", activeType],
        queryFn: async () => {
            const res = await api.get<UserUsage[]>("/metrics/summary/users", {
                params: { resource_type: activeType }
            });
            return res.data;
        }
    });

    const totalUnits = useMemo(() => 
        userData?.reduce((acc, curr) => acc + Number(curr.total_quantity), 0) || 0
    , [userData]);

    const estimatedCost = useMemo(() => 
        totalUnits * config.costPerUnit
    , [totalUnits, config.costPerUnit]);

    const chartData = useMemo(() => 
        dailyData?.map(d => ({
            date: new Date(d.usage_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            quantity: Number(d.total_quantity),
            rawDate: d.usage_date
        }))
    , [dailyData]);

    return (
        <div className="min-h-screen bg-slate-50 p-8 pb-24">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-2">
                            <Button
                                startContent={<FaHome />}
                                onPress={() => navigate("/")}
                                variant="flat"
                                size="sm"
                            >
                                Home
                            </Button>
                            <Button
                                startContent={<FaArrowLeft />}
                                onPress={() => navigate("/devdashboard")}
                                variant="flat"
                                size="sm"
                                className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
                            >
                                Back to Dashboard
                            </Button>
                        </div>

                        <Tabs 
                            aria-label="Resource Types" 
                            color={config.color} 
                            variant="bordered"
                            selectedKey={activeType}
                            onSelectionChange={(key) => setActiveType(key as string)}
                            classNames={{
                                tabList: "bg-white shadow-sm border-slate-200",
                                cursor: "shadow-none"
                            }}
                        >
                            {Object.entries(RESOURCE_CONFIG).map(([key, cfg]) => (
                                <Tab
                                    key={key}
                                    title={
                                        <div className="flex items-center gap-2">
                                            {cfg.icon}
                                            <span>{cfg.label}</span>
                                        </div>
                                    }
                                />
                            ))}
                        </Tabs>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className={`p-3 rounded-xl bg-${config.color}-50 text-${config.color}-600`}>
                            {config.icon}
                        </div>
                        <div>
                            <h1 className="text-4xl font-bold text-slate-800">{config.label} Usage Report</h1>
                            <p className="text-slate-600">{config.description}</p>
                        </div>
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    <Card className="border border-slate-200 shadow-sm">
                        <CardBody className="flex flex-row items-center gap-4 p-6">
                            <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
                                <FaChartBar size={20} />
                            </div>
                            <div>
                                <p className="text-sm text-slate-500 font-medium">Total Requests</p>
                                <h3 className="text-2xl font-bold text-slate-800">{totalUnits.toLocaleString()}</h3>
                            </div>
                        </CardBody>
                    </Card>
                    <Card className="border border-slate-200 shadow-sm">
                        <CardBody className="flex flex-row items-center gap-4 p-6">
                            <div className="p-3 bg-green-50 text-green-600 rounded-lg">
                                <FaCalculator size={20} />
                            </div>
                            <div>
                                <p className="text-sm text-slate-500 font-medium">Estimated Cost</p>
                                <h3 className="text-2xl font-bold text-slate-800">${estimatedCost.toFixed(2)}</h3>
                            </div>
                        </CardBody>
                    </Card>
                    <Card className="border border-slate-200 shadow-sm">
                        <CardBody className="flex flex-row items-center gap-4 p-6">
                            <div className="p-3 bg-purple-50 text-purple-600 rounded-lg">
                                <FaUser size={20} />
                            </div>
                            <div>
                                <p className="text-sm text-slate-500 font-medium">Active Users</p>
                                <h3 className="text-2xl font-bold text-slate-800">{userData?.length || 0}</h3>
                            </div>
                        </CardBody>
                    </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Daily Trend Chart */}
                    <Card className="border border-slate-200 shadow-sm overflow-hidden">
                        <CardBody className="p-6">
                            <h3 className="text-lg font-bold text-slate-800 mb-6">Last 14 Days Trend</h3>
                            <div className="h-64 w-full min-w-0">
                                {dailyLoading ? (
                                    <Skeleton className="h-full w-full rounded-lg" />
                                ) : chartData && chartData.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                                        <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                            <XAxis 
                                                dataKey="date" 
                                                axisLine={false}
                                                tickLine={false}
                                                tick={{ fontSize: 10, fill: '#94a3b8' }}
                                                dy={10}
                                            />
                                            <YAxis 
                                                axisLine={false}
                                                tickLine={false}
                                                tick={{ fontSize: 10, fill: '#94a3b8' }}
                                            />
                                            <Tooltip 
                                                cursor={{ fill: '#f8fafc' }}
                                                contentStyle={{ 
                                                    borderRadius: '8px', 
                                                    border: 'none', 
                                                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                                                    fontSize: '12px'
                                                }}
                                            />
                                            <Bar 
                                                dataKey="quantity" 
                                                radius={[4, 4, 0, 0]}
                                                animationDuration={1500}
                                            >
                                                {chartData.map((entry, index) => (
                                                    <Cell 
                                                        key={`cell-${index}`} 
                                                        fill={index === (chartData.length - 1) ? config.chartColor : config.chartBg} 
                                                    />
                                                ))}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-slate-400 border-2 border-dashed border-slate-100 rounded-lg">
                                        No data recorded for {config.label} yet
                                    </div>
                                )}
                            </div>
                        </CardBody>
                    </Card>

                    {/* User Summary Table */}
                    <Card className="border border-slate-200 shadow-sm">
                        <CardBody className="p-6">
                            <h3 className="text-lg font-bold text-slate-800 mb-6">Consumption by User</h3>
                            <Table aria-label="User usage table" removeWrapper className="max-h-[300px] overflow-y-auto">
                                <TableHeader>
                                    <TableColumn>USER</TableColumn>
                                    <TableColumn align="end">REQUESTS</TableColumn>
                                    <TableColumn align="end">COST (EST)</TableColumn>
                                </TableHeader>
                                <TableBody emptyContent="No user data available" isLoading={userLoading} loadingContent={<Skeleton className="h-20 w-full" />}>
                                    {(userData || []).map((user) => (
                                        <TableRow key={user.user_id}>
                                            <TableCell>
                                                <div className="font-medium text-slate-700 truncate max-w-[200px]" title={user.email}>
                                                    {user.email}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-slate-600">{Number(user.total_quantity).toLocaleString()}</div>
                                            </TableCell>
                                            <TableCell>
                                                <Chip size="sm" variant="flat" color={config.color}>
                                                    ${(Number(user.total_quantity) * config.costPerUnit).toFixed(2)}
                                                </Chip>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardBody>
                    </Card>
                </div>
                
                {/* Info Footer */}
                <div className="mt-8 p-4 bg-slate-100 rounded-lg border border-slate-200">
                   <p className="text-xs text-slate-500 italic">
                       * Costs are estimated based on a rate of ${(config.costPerUnit * 1000).toFixed(4)} per 1,000 requests for {config.label}. 
                       This breakdown includes {config.description}.
                   </p>
                </div>
            </div>
        </div>
    );
}
