import { Button, Card, CardBody, Skeleton, Table, TableHeader, TableColumn, TableBody, TableRow, TableCell, Chip, Tabs, Tab } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { FaArrowLeft, FaHome, FaMap, FaCalculator, FaChartBar, FaUser, FaLayerGroup, FaThLarge, FaInfoCircle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import { usePublicConfig } from "../../hooks/usePublicConfig";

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
    description: string;
}> = {
    "MAPBOX_TILE": {
        label: "Mapbox",
        icon: <FaMap />,
        color: "primary",
        description: "Standard Mapbox base map tiles"
    },
    "VECTOR_TILE": {
        label: "Vector Tiles",
        icon: <FaLayerGroup />,
        color: "secondary",
        description: "Internal PMTiles and dynamic vector layers"
    },
    "RASTER_TILE": {
        label: "Raster Tiles",
        icon: <FaThLarge />,
        color: "success",
        description: "Cloud Optimized GeoTIFF (COG) serving"
    }
};

export default function MapUsageReport() {
    const navigate = useNavigate();
    const { data: publicConfig, isLoading: configLoading } = usePublicConfig();
    const [activeType, setActiveType] = useState<string>("MAPBOX_TILE");
    const config = RESOURCE_CONFIG[activeType];

    // Resolve current rate from DB only - no fallback
    const currentRate = useMemo(() => {
        return publicConfig?.pricing_rates?.[activeType];
    }, [publicConfig, activeType]);

    const rateUnavailable = !configLoading && currentRate === undefined;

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

    const estimatedCost = useMemo(() => {
        if (currentRate === undefined) return 0;
        return totalUnits * currentRate;
    }, [totalUnits, currentRate]);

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
                                {rateUnavailable ? (
                                    <span className="text-xs font-bold text-danger italic">Pricing Unavailable</span>
                                ) : (
                                    <h3 className="text-2xl font-bold text-slate-800">${estimatedCost.toFixed(2)}</h3>
                                )}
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

                <div className="grid grid-cols-1 gap-8">
                    {/* User Summary Table */}
                    <Card className="border border-slate-200 shadow-sm">
                        <CardBody className="p-6">
                            <h3 className="text-lg font-bold text-slate-800 mb-6">Consumption by User</h3>
                            <Table aria-label="User usage table" removeWrapper className="max-h-[600px] overflow-y-auto">
                                <TableHeader>
                                    <TableColumn>USER</TableColumn>
                                    <TableColumn align="end">REQUESTS</TableColumn>
                                    <TableColumn align="end">COST (EST)</TableColumn>
                                </TableHeader>
                                <TableBody emptyContent="No user data available" isLoading={userLoading} loadingContent={<Skeleton className="h-20 w-full" />}>
                                    {(userData || []).map((user) => (
                                        <TableRow key={user.user_id}>
                                            <TableCell>
                                                <div className="font-medium text-slate-700 truncate" title={user.email}>
                                                    {user.email}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-slate-600">{Number(user.total_quantity).toLocaleString()}</div>
                                            </TableCell>
                                            <TableCell>
                                                {rateUnavailable ? (
                                                    <Chip size="sm" variant="flat" color="danger">Error</Chip>
                                                ) : (
                                                    <Chip size="sm" variant="flat" color={config.color}>
                                                        ${(Number(user.total_quantity) * currentRate).toFixed(2)}
                                                    </Chip>
                                                )}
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
                   {rateUnavailable ? (
                       <p className="text-xs text-danger font-bold flex items-center gap-2">
                           <FaInfoCircle />
                           ERROR: Unit rates for {config.label} are not configured in the system. Cost estimation is disabled.
                       </p>
                   ) : (
                       <p className="text-xs text-slate-500 italic">
                           * Costs are estimated based on a rate of ${(currentRate! * 1000).toFixed(4)} per 1,000 requests for {config.label}. 
                           This breakdown includes {config.description}.
                       </p>
                   )}
                </div>
            </div>
        </div>
    );
}
