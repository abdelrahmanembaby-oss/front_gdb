import { Button, Card, CardBody, Skeleton, Table, TableHeader, TableColumn, TableBody, TableRow, TableCell, Chip } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { FaArrowLeft, FaHome, FaMap, FaCalculator, FaChartBar, FaUser } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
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

const TILE_COST = 0.00025; // Example: $0.25 per 1000 tiles

export default function MapUsageReport() {
    const navigate = useNavigate();

    const { data: dailyData, isLoading: dailyLoading } = useQuery({
        queryKey: ["usage-summary-daily"],
        queryFn: async () => {
            const res = await api.get<DailyUsage[]>("/metrics/summary/daily", {
                params: { resource_type: "MAPBOX_TILE", days: 14 }
            });
            return res.data;
        }
    });

    const { data: userData, isLoading: userLoading } = useQuery({
        queryKey: ["usage-summary-users"],
        queryFn: async () => {
            const res = await api.get<UserUsage[]>("/metrics/summary/users", {
                params: { resource_type: "MAPBOX_TILE" }
            });
            return res.data;
        }
    });

    const totalTiles = userData?.reduce((acc, curr) => acc + curr.total_quantity, 0) || 0;
    const estimatedCost = totalTiles * TILE_COST;

    const maxDaily = dailyData ? Math.max(...dailyData.map(d => d.total_quantity)) : 0;

    return (
        <div className="min-h-screen bg-slate-50 p-8">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4">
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
                    <div className="flex items-center gap-4">
                        <div className="bg-blue-100 p-3 rounded-xl text-blue-600">
                            <FaMap size={24} />
                        </div>
                        <div>
                            <h1 className="text-4xl font-bold text-slate-800">Mapbox Usage Report</h1>
                            <p className="text-slate-600">Track tile consumption and estimated costs by user and day</p>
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
                                <p className="text-sm text-slate-500 font-medium">Total Tiles (All Time)</p>
                                <h3 className="text-2xl font-bold text-slate-800">{totalTiles.toLocaleString()}</h3>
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
                                <p className="text-sm text-slate-500 font-medium">Active Map Users</p>
                                <h3 className="text-2xl font-bold text-slate-800">{userData?.length || 0}</h3>
                            </div>
                        </CardBody>
                    </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Daily Trend Chart */}
                    <Card className="border border-slate-200 shadow-sm">
                        <CardBody className="p-6">
                            <h3 className="text-lg font-bold text-slate-800 mb-6">Last 14 Days Trend</h3>
                            {dailyLoading ? (
                                <div className="space-y-4">
                                    <Skeleton className="h-40 w-full rounded-lg" />
                                </div>
                            ) : dailyData && dailyData.length > 0 ? (
                                <div className="flex items-end justify-between h-48 gap-2 px-2">
                                    {[...dailyData].reverse().map((day) => {
                                        const heightPercent = maxDaily > 0 ? (day.total_quantity / maxDaily) * 100 : 0;
                                        return (
                                            <div key={day.usage_date} className="flex-1 flex flex-col items-center group">
                                                <div 
                                                    className="w-full bg-blue-500 rounded-t-sm group-hover:bg-blue-600 transition-all relative"
                                                    style={{ height: `${Math.max(heightPercent, 2)}%` }}
                                                >
                                                    <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                                                        {day.total_quantity.toLocaleString()} tiles
                                                    </div>
                                                </div>
                                                <span className="text-[10px] text-slate-400 mt-2 rotate-45 origin-left">
                                                    {new Date(day.usage_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="h-48 flex items-center justify-center text-slate-400 border-2 border-dashed border-slate-100 rounded-lg">
                                    No data recorded yet
                                </div>
                            )}
                        </CardBody>
                    </Card>

                    {/* User Summary Table */}
                    <Card className="border border-slate-200 shadow-sm">
                        <CardBody className="p-6">
                            <h3 className="text-lg font-bold text-slate-800 mb-6">Consumption by User</h3>
                            <Table aria-label="User usage table" removeWrapper className="max-h-[300px] overflow-y-auto">
                                <TableHeader>
                                    <TableColumn>USER</TableColumn>
                                    <TableColumn align="end">TILES</TableColumn>
                                    <TableColumn align="end">COST (EST)</TableColumn>
                                </TableHeader>
                                <TableBody emptyContent="No user data available">
                                    {(userData || []).map((user) => (
                                        <TableRow key={user.user_id}>
                                            <TableCell>
                                                <div className="font-medium text-slate-700 truncate max-w-[200px]" title={user.email}>
                                                    {user.email}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-slate-600">{user.total_quantity.toLocaleString()}</div>
                                            </TableCell>
                                            <TableCell>
                                                <Chip size="sm" variant="flat" color="success">
                                                    ${(user.total_quantity * TILE_COST).toFixed(2)}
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
                       * Costs are estimated based on a rate of ${(TILE_COST * 1000).toFixed(4)} per 1,000 tiles. 
                       Platform-level fixed costs (GCP, Mapbox base subscription) are not included in this per-user breakdown.
                   </p>
                </div>
            </div>
        </div>
    );
}
