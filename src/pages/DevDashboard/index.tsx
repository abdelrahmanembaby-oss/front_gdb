import { Card, CardBody, Pagination, Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FaCode, FaProjectDiagram } from "react-icons/fa";
import api from "../../axios/Axios";
import CodeCard from "./CodeCard";
import DashboardHeader from "./DashboardHeader";
import StatsCards from "./StatsCards";

interface PythonCode {
  id: string;
  code: string;
  description?: string;
  type: "tool" | "workflow";
  created_at?: string;
  updated_at?: string;
}

export default function DevDashboard() {
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [codeType, setCodeType] = useState<"tool" | "workflow">("tool");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["python-codes", codeType, page, pageSize],
    queryFn: async () => {
      const res = await api.get<{ items: PythonCode[]; total: number }>(
        "/dev/python-codes",
        {
          params: {
            type: codeType,
            page,
            page_size: pageSize,
          },
        }
      );
      return res.data;
    },
    enabled: !!codeType,
  });

  const handleCodeTypeChange = (type: "tool" | "workflow") => {
    setCodeType(type);
    setPage(1);
  };

  if (isLoading)
    return (
      <div className="min-h-screen bg-slate-50 p-8">
        <div className="max-w-7xl mx-auto">
          <div className="mb-8">
            <Skeleton className="h-10 w-64 rounded-lg mb-2" />
            <Skeleton className="h-4 w-96 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-lg" />
            ))}
          </div>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-48 rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );

  if (isError)
    return (
      <div className="min-h-screen bg-slate-50 p-8 flex items-center justify-center">
        <Card className="max-w-md border border-red-200">
          <CardBody className="text-center p-8">
            <div className="text-red-600 text-5xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">Failed to Load Data</h2>
            <p className="text-slate-600">Unable to fetch Python {codeType} codes</p>
          </CardBody>
        </Card>
      </div>
    );

  const totalPages = data ? Math.ceil(data.total / pageSize) : 1;

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        <DashboardHeader
          codeType={codeType}
          onCodeTypeChange={handleCodeTypeChange}
        />

        <StatsCards
          codeType={codeType}
          total={data?.total || 0}
          currentPage={page}
          totalPages={totalPages}
          itemsShowing={data?.items.length || 0}
        />

        {/* Code Cards Grid */}
        <div className="space-y-6">
          {data?.items.map((entry, idx) => (
            <CodeCard key={entry.id} entry={entry} index={idx} />
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-8 flex justify-center">
            <Card className="shadow-sm border border-slate-200">
              <CardBody className="p-4">
                <Pagination
                  total={totalPages}
                  page={page}
                  showControls
                  classNames={{
                    cursor: "bg-slate-800 text-white font-semibold",
                  }}
                  onChange={(newPage) => setPage(newPage)}
                />
              </CardBody>
            </Card>
          </div>
        )}

        {/* Empty State */}
        {data?.items.length === 0 && (
          <Card className="shadow-sm border border-slate-200">
            <CardBody className="text-center p-12">
              <div className="text-slate-300 mb-4 flex justify-center">
                {codeType === "tool" ? <FaCode size={64} /> : <FaProjectDiagram size={64} />}
              </div>
              <h3 className="text-xl font-semibold text-slate-700 mb-2">No {codeType}s found</h3>
              <p className="text-slate-500">Start by creating your first {codeType}</p>
            </CardBody>
          </Card>
        )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}