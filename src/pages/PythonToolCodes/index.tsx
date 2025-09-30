import { Pagination, Select, SelectItem, Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import api from "../../axios/Axios";
import { CodeBlock } from "../../components/CodeBlock";

interface PythonCode {
  id: string;
  code: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export default function DevDashboard() {
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [codeType, setCodeType] = useState<"tool" | "workflow">("tool");

  const endpoint =
    codeType === "tool"
      ? "/dev/python-tool-codes"
      : "/dev/python-workflow-codes";

  const { data, isLoading, isError } = useQuery({
    queryKey: ["python-codes", codeType, page, pageSize],
    queryFn: async () => {
      const res = await api.get<{ items: PythonCode[]; total: number }>(
        endpoint,
        {
          params: {
            page,
            page_size: pageSize,
          },
        }
      );
      return res.data;
    },
  });

  if (isLoading)
    return (
      <div className="p-6">
        {[...Array(pageSize)].map((_, i) => (
          <Skeleton key={i} className="h-6 w-full rounded-md mb-2" />
        ))}
      </div>
    );

  if (isError)
    return (
      <div className="p-6 text-red-500">
        ⚠️ Failed to load Python {codeType} codes
      </div>
    );

  const totalPages = data ? Math.ceil(data.total / pageSize) : 1;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">Developer Dashboard</h1>
        <Select
          size="sm"
          label="Select Type"
          selectedKeys={[codeType]}
          onChange={(e) => setCodeType(e.target.value as "tool" | "workflow")}
          className="w-[180px]"
        >
          <SelectItem key="tool">Tool</SelectItem>
          <SelectItem key="workflow">Workflow</SelectItem>
        </Select>
      </div>

      <div className="overflow-x-auto border rounded-lg">
        <table className="w-full border-collapse">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-2 text-left border-b">Description</th>
              <th className="p-2 text-left border-b">Code</th>
              <th className="p-2 text-left border-b">Created At</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((entry) => (
              <tr key={entry.id} className="hover:bg-gray-50">
                <td className="p-2 border-b">{entry.description || "-"}</td>
                <td className="p-2 border-b">
                  <CodeBlock className="max-h-[300px]" code={entry.code} />
                </td>
                <td className="p-2 border-b">
                  {entry.created_at
                    ? new Date(entry.created_at).toLocaleDateString()
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex justify-center">
          <Pagination
            total={totalPages}
            page={page}
            showControls
            isCompact
            onChange={(newPage) => setPage(newPage)}
          />
        </div>
      )}
    </div>
  );
}
