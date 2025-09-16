import { Pagination, Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import api from "../../axios/Axios";
import { CodeBlock } from "../../components/CodeBlock";

interface PythonToolCode {
    id: string;
    code: string;
    description?: string;
    created_at?: string;
    updated_at?: string;
}

export default function ToolCodes() {
    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);

    const { data, isLoading, isError } = useQuery({
        queryKey: ["python-tool-codes", page, pageSize],
        queryFn: async () => {
            const res = await api.get<{ items: PythonToolCode[]; total: number }>(
                "/dev/python-tool-codes",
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
                ⚠️ Failed to load Python tool codes
            </div>
        );

    const totalPages = data ? Math.ceil(data.total / pageSize) : 1;

    return (
        <div className="p-6">
            <h1 className="text-xl font-bold mb-4">Python Tool Codes</h1>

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
                        {data?.items.map((tool) => (
                            <tr key={tool.id} className="hover:bg-gray-50">
                                <td className="p-2 border-b">{tool.description || "-"}</td>
                                <td className="p-2 border-b">
                                    <CodeBlock className="max-h-[300px]" code={tool.code} />
                                </td>
                                <td className="p-2 border-b">
                                    {tool.created_at
                                        ? new Date(tool.created_at).toLocaleDateString()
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
