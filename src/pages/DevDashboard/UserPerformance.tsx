import {
  Card,
  CardBody,
  Input,
  Button,
  Spinner
} from "@heroui/react";

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { FaChevronRight, FaChevronDown } from "react-icons/fa";
import api from "../../axios/Axios";

interface PerformanceItem {
  task_id: number;
  session_id: string;
  tool_name: string;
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

type Session = {
  id: string;
  cost: number;
  jobs: PerformanceItem[];
};

type ComponentNode = {
  cost: number;
  sessions?: Record<string, Session>;
  server_vm?: number;
  database_vm?: number;
};

type UserNode = {
  id: number;
  name: string;
  email: string;
  cost: number;
  components: Record<string, ComponentNode>;
};

export default function UserHierarchyReport() {

  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggle = (key: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });

  const [endDate, setEndDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );

  /*
  ============================
  FETCH PERFORMANCE DATA
  ============================
  */

  const { data: performanceData = [], isLoading, refetch } = useQuery({
    queryKey: ["performance", startDate, endDate],
    queryFn: async () => {

      const res = await api.post("/dev/reports/performance", {
        start_date: new Date(`${startDate}T00:00:00Z`).toISOString(),
        end_date: new Date(`${endDate}T23:59:59Z`).toISOString(),
        page: 1,
        page_size: 100
      });

      return res.data?.items || [];
    }
  });

  /*
  ============================
  FETCH BILLING SUMMARY
  ============================
  */

  const { data: billingSummaries = [] } = useQuery({
    queryKey: ["billing-summary", startDate, endDate],
    enabled: performanceData.length > 0,
    queryFn: async () => {

      const users = [...new Set(
        performanceData.map((p: PerformanceItem) => p.user.id)
      )];

      const results = await Promise.all(
        users.map(async (userId) => {

          const res = await api.get("/metrics/usage/summary", {
            params: {
              user_id: userId,
              start_date: startDate,
              end_date: endDate
            }
          });

          return {
            user_id: userId,
            ...res.data.summary
          };

        })
      );

      return results;
    }
  });

  /*
  ============================
  BUILD HIERARCHY
  ============================
  */

  const hierarchy = useMemo(() => {

    const company = {
      totalCost: 0,
      users: {} as Record<string, UserNode>
    };

    performanceData.forEach((item: PerformanceItem) => {

      const email = item.user.email;
      const name = item.user.full_name;

      const component =
        item.tool_name === "PREPROCESS ASSET"
          ? "processing"
          : "upload";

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
            bucket: { cost: 0 },
            infrastructure: { cost: 0, server_vm: 0, database_vm: 0 }
          }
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
          jobs: []
        };
      }

      const session = comp.sessions![item.session_id];
      session.cost += cost;
      session.jobs.push(item);

    });

    /*
    ============================
    ADD BILLING COSTS
    ============================
    */

    billingSummaries.forEach((summary: any) => {

      const user = Object.values(company.users)
        .find(u => u.id === summary.user_id);

      if (!user) return;

      const mapboxCost = summary?.breakdown?.MAPBOX_TILE || 0;
      const bucketCost = summary?.breakdown?.GCS_STORAGE_GB_MONTH || 0;
      const cloudRunCost = summary?.breakdown?.GIS_TASKS || 0;

      const infraTotal = summary?.breakdown?.INFRA_TOTAL || 0;
      const vmCost = summary?.breakdown?.INFRA_VM || 0;
      const dbCost = summary?.breakdown?.INFRA_DB || 0;

      user.components.mapbox.cost += mapboxCost;
      user.components.bucket.cost += bucketCost;
      user.components.cloud_run.cost += cloudRunCost;

      user.components.infrastructure.cost += infraTotal;
      user.components.infrastructure.server_vm! += vmCost;
      user.components.infrastructure.database_vm! += dbCost;

      const total = mapboxCost + bucketCost + cloudRunCost + infraTotal;

      user.cost += total;
      company.totalCost += total;

    });

    return company;

  }, [performanceData, billingSummaries]);

  /*
  ============================
  UI CONFIG
  ============================
  */

  const componentOrder = [
    "upload",
    "processing",
    "mapbox",
    "cloud_run",
    "bucket",
    "infrastructure"
  ];

  const labels: Record<string, string> = {
    upload: "Data Upload",
    processing: "Data Processing",
    mapbox: "Mapbox Tiles",
    cloud_run: "Google Cloud Run",
    bucket: "Bucket Storage",
    infrastructure: "Infrastructure"
  };

  return (

    <div className="p-8 bg-slate-50 min-h-screen">

      <div className="max-w-5xl mx-auto space-y-6">

        <h1 className="text-3xl font-bold">User Cost Report</h1>

        <Card>

          <CardBody className="flex gap-4 items-end">

            <Input
              type="date"
              label="Start Date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />

            <Input
              type="date"
              label="End Date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />

            <Button color="primary" onPress={() => refetch()}>
              Fetch
            </Button>

          </CardBody>

        </Card>

        <Card>

          <CardBody>

            {isLoading && <Spinner />}

            {!isLoading && (

              <div className="border rounded-lg">

                <div className="p-4 bg-slate-800 text-white flex justify-between font-semibold">

                  <div>Company</div>
                  <div>${hierarchy.totalCost.toFixed(2)}</div>

                </div>

                {Object.values(hierarchy.users).map((user) => (

                  <div key={user.email} className="border-t">

                    <div
                      className="flex justify-between p-3 bg-slate-100 cursor-pointer"
                      onClick={() => toggle(user.email)}
                    >

                      <div className="flex items-center gap-2">

                        {expanded.has(user.email)
                          ? <FaChevronDown size={12}/>
                          : <FaChevronRight size={12}/>
                        }

                        {user.name}

                      </div>

                      <div>${user.cost.toFixed(2)}</div>

                    </div>

                    {expanded.has(user.email) && (

                      <div>

                        {componentOrder.map((compKey) => {

                          const comp = user.components[compKey];
                          if (!comp || comp.cost === 0) return null;

                          const compId = `${user.email}-${compKey}`;

                          return (

                            <div key={compKey} className="border-t">

                              <div
                                className="flex justify-between p-2 cursor-pointer"
                                onClick={() =>
                                  ["upload", "processing"].includes(compKey) &&
                                  toggle(compId)
                                }
                              >

                                <div className="flex items-center gap-2">

                                  {["upload","processing"].includes(compKey) && (
                                    expanded.has(compId)
                                      ? <FaChevronDown size={12}/>
                                      : <FaChevronRight size={12}/>
                                  )}

                                  {labels[compKey]}

                                </div>

                                <div>${comp.cost.toFixed(2)}</div>

                              </div>

                            </div>

                          );

                        })}

                      </div>

                    )}

                  </div>

                ))}

              </div>

            )}

          </CardBody>

        </Card>

      </div>

    </div>

  );

}