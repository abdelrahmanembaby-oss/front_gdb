import {
  Button,
  Card,
  CardBody,
  Input,
  Pagination,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FaArrowLeft, FaSearch } from "react-icons/fa";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../axios/Axios";
import type { PaginatedDevUserResponse } from "../../types/api.types";

const DEFAULT_PAGE_SIZE = 20;

export default function DevUsageUsers() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(
    searchParams.get("q") || ""
  );

  const page = Number(searchParams.get("page") || "1");
  const pageSize = Number(searchParams.get("page_size") || DEFAULT_PAGE_SIZE);
  const query = searchParams.get("q") || "";

  const {
    data,
    isError,
    isFetching,
  } = useQuery({
    queryKey: ["dev-users", page, pageSize, query],
    queryFn: async () => {
      const res = await api.get<PaginatedDevUserResponse>("/dev/users", {
        params: {
          page,
          page_size: pageSize,
          q: query || undefined,
        },
      });
      return res.data;
    },
  });

  const totalPages = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, Math.ceil(data.total / pageSize));
  }, [data, pageSize]);

  const handleSearch = () => {
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) {
      next.set("q", searchInput.trim());
    } else {
      next.delete("q");
    }
    next.set("page", "1");
    next.set("page_size", String(pageSize));
    setSearchParams(next);
  };

  const handlePageChange = (newPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(newPage));
    next.set("page_size", String(pageSize));
    setSearchParams(next);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <title>Developer Dashboard - Usage Reports</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta
        name="description"
        content="Search users and view monthly LLM usage reports."
      />
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              startContent={<FaArrowLeft />}
              variant="flat"
              className="bg-white shadow-sm border border-slate-200 hover:border-slate-300"
              onPress={() => navigate("/devdashboard")}
            >
              Back
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-800">
                Usage Reports
              </h1>
              <p className="text-slate-600">
                Search users and open their monthly usage breakdown
              </p>
            </div>
          </div>
        </div>

        <Card className="border border-slate-200 shadow-sm">
          <CardBody className="p-6 flex flex-col gap-4 md:flex-row md:items-center">
            <Input
              label="Search users"
              placeholder="Name or email"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSearch();
                }
              }}
            />
            <Button
              color="primary"
              startContent={<FaSearch />}
              onPress={handleSearch}
              isDisabled={!searchInput.trim()}
            >
              Search
            </Button>
            {query && (
              <Button
                variant="light"
                onPress={() => {
                  setSearchInput("");
                  const next = new URLSearchParams(searchParams);
                  next.delete("q");
                  next.set("page", "1");
                  setSearchParams(next);
                }}
              >
                Clear
              </Button>
            )}
          </CardBody>
        </Card>

        {isError && (
          <Card className="border border-red-200">
            <CardBody className="p-8 text-center text-red-600">
              Failed to load users. Try again.
            </CardBody>
          </Card>
        )}

        <Card className="border border-slate-200 shadow-sm">
          <CardBody className="p-0 relative">
            {isFetching && (
              <div className="absolute inset-0 bg-white/60 flex flex-col gap-4 justify-center items-center backdrop-blur-sm rounded-lg z-10">
                {[...Array(3)].map((_, i) => (
                  <Skeleton
                    key={i}
                    className="h-12 w-full rounded-lg max-w-5xl"
                  />
                ))}
              </div>
            )}

            <Table aria-label="Users list">
              <TableHeader>
                <TableColumn>Name</TableColumn>
                <TableColumn>Email</TableColumn>
                <TableColumn>User ID</TableColumn>
                <TableColumn>Joined</TableColumn>
                <TableColumn>Action</TableColumn>
              </TableHeader>
              <TableBody
                emptyContent={
                  isFetching ? "Loading users..." : "No users found"
                }
              >
                {data?.items.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      {user.first_name} {user.last_name || ""}
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>{user.id}</TableCell>
                    <TableCell>
                      {user.created_at
                        ? new Date(user.created_at).toLocaleDateString()
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        color="secondary"
                        variant="flat"
                        onPress={() =>
                          navigate(`/devdashboard/usage/${user.id}`)
                        }
                      >
                        View report
                      </Button>
                    </TableCell>
                  </TableRow>
                )) || []}
              </TableBody>
            </Table>
          </CardBody>
        </Card>

        {totalPages > 1 && (
          <div className="flex justify-center">
            <Card className="shadow-sm border border-slate-200">
              <CardBody className="p-4">
                <Pagination
                  total={totalPages}
                  page={page}
                  showControls
                  classNames={{
                    cursor: "bg-slate-800 text-white font-semibold",
                  }}
                  onChange={handlePageChange}
                />
              </CardBody>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
