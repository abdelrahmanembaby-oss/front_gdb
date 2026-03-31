import { Card, CardBody, Pagination, Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FaCode, FaProjectDiagram } from "react-icons/fa";
import api from "../../axios/Axios";
import type { PaginatedPythonCodeResponse } from "../../types/api.types";
import CodeCard from "./CodeCard";
import DashboardHeader from "./DashboardHeader";
import StatsCards from "./StatsCards";

export default function AdminDashboard() {
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [codeType, setCodeType] = useState<"tool" | "workflow">("tool");

  const {
    data,
    isError,
    isFetching,
  } = useQuery({
    queryKey: ["python-codes", codeType, page, pageSize],
    queryFn: async () => {
      const res = await api.get<PaginatedPythonCodeResponse>(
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
  });

  const handleCodeTypeChange = (type: "tool" | "workflow") => {
    setCodeType(type);
    setPage(1);
  };

  if (isError)
    return (
      <div className="min-h-screen bg-slate-50 p-8 flex items-center justify-center">
        <Card className="max-w-md border border-red-200">
          <CardBody className="text-center p-8">
            <div className="text-red-600 text-5xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold text-slate-800 mb-2">
              Failed to Load Data
            </h2>
            <p className="text-slate-600">
              Unable to fetch Python {codeType} codes
            </p>
          </CardBody>
        </Card>
      </div>
    );

  const totalPages = data ? Math.ceil(data.total / pageSize) : 1;

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <title>Developer Dashboard</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="description" content="Internal tools dashboard for developers." />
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
        <div className="space-y-6 relative">
          {/* Overlay loader (smooth) */}
          {isFetching && (
            <div className="absolute inset-0 bg-white/60 flex flex-col gap-4 justify-center items-center backdrop-blur-sm rounded-lg z-10">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-40 w-full rounded-lg max-w-3xl" />
              ))}
            </div>
          )}

          {!isFetching &&
            data?.items.map((entry, idx) => (
              <CodeCard key={entry.id} entry={entry} index={idx} />
            ))}

          {data?.items.length === 0 && !isFetching && (
            <Card className="shadow-sm border border-slate-200">
              <CardBody className="text-center p-12">
                <div className="text-slate-300 mb-4 flex justify-center">
                  {codeType === "tool" ? (
                    <FaCode size={64} />
                  ) : (
                    <FaProjectDiagram size={64} />
                  )}
                </div>
                <h3 className="text-xl font-semibold text-slate-700 mb-2">
                  No {codeType}s found
                </h3>
                <p className="text-slate-500">
                  Start by creating your first {codeType}
                </p>
              </CardBody>
            </Card>
          )}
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
      </div>
    </div>
  );
}
