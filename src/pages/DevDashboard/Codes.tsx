import { Card, CardBody, Pagination, Skeleton, Input, Button, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Textarea, Select, SelectItem, addToast, useDisclosure } from "@heroui/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FaCode, FaPlus, FaProjectDiagram, FaSearch } from "react-icons/fa";
import { useSearchParams, useNavigate } from "react-router-dom";
import api from "../../axios/Axios";
import type { PaginatedPythonCodeResponse } from "../../types/api.types";
import CodeCard from "./CodeCard";
import DashboardHeader from "./DashboardHeader";
import StatsCards from "./StatsCards";

const DEFAULT_PAGE_SIZE = 10;

export default function Codes() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isOpen, onOpen, onClose } = useDisclosure();
  
  const [codeType, setCodeType] = useState<"tool" | "workflow">("tool");

  // Form State
  const [newCode, setNewCode] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newType, setNewType] = useState<"tool" | "workflow">("tool");
  
  // Search and Pagination from URL
  const page = Number(searchParams.get("page") || "1");
  const pageSize = Number(searchParams.get("page_size") || DEFAULT_PAGE_SIZE);
  const query = searchParams.get("q") || "";
  const [searchInput, setSearchInput] = useState(query);

  const {
    data,
    isError,
    isFetching,
  } = useQuery({
    queryKey: ["python-codes", codeType, page, pageSize, query],
    queryFn: async () => {
      const res = await api.get<PaginatedPythonCodeResponse>(
        "/dev/python-codes",
        {
          params: {
            type: codeType,
            page,
            page_size: pageSize,
            q: query || undefined,
          },
        }
      );
      return res.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: { code: string; description: string; type: string }) => {
      const res = await api.post("/dev/python-codes", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["python-codes"] });
      addToast({
        title: "Success",
        description: "Code added successfully!",
        color: "success"
      });
      handleClose();
    },
    onError: (error: any) => {
      addToast({
        title: "Error",
        description: error?.response?.data?.detail || "Failed to add code",
        color: "danger"
      });
    }
  });

  const handleClose = () => {
    setNewCode("");
    setNewDescription("");
    setNewType("tool");
    onClose();
  };

  const handleSave = () => {
    if (!newCode.trim()) {
      addToast({
        title: "Required",
        description: "Code content is required",
        color: "warning"
      });
      return;
    }
    createMutation.mutate({
      code: newCode,
      description: newDescription,
      type: newType
    });
  };

  const handleCodeTypeChange = (type: "tool" | "workflow") => {
    setCodeType(type);
    const next = new URLSearchParams(searchParams);
    next.set("page", "1");
    setSearchParams(next);
  };

  const handleSearch = () => {
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) {
      next.set("q", searchInput.trim());
    } else {
      next.delete("q");
    }
    next.set("page", "1");
    setSearchParams(next);
  };

  const handlePageChange = (newPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(newPage));
    setSearchParams(next);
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
      <title>Developer Dashboard - Codes</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="description" content="Internal tools dashboard for developers." />
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <DashboardHeader
            codeType={codeType}
            onCodeTypeChange={handleCodeTypeChange}
          />
          <Button
            color="primary"
            startContent={<FaPlus />}
            onPress={onOpen}
          >
            Add Code
          </Button>
        </div>

        <Card className="border border-slate-200 shadow-sm">
          <CardBody className="p-6 flex flex-col gap-4 md:flex-row md:items-center">
            <Input
              className="flex-1"
              label={`Search ${codeType}s`}
              placeholder="Description or code content"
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
              size="lg"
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
                size="lg"
              >
                Clear
              </Button>
            )}
          </CardBody>
        </Card>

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
                  onChange={handlePageChange}
                />
              </CardBody>
            </Card>
          </div>
        )}
        {/* Add Code Modal */}
        <Modal 
          isOpen={isOpen} 
          onClose={handleClose}
          size="2xl"
          scrollBehavior="inside"
        >
          <ModalContent>
            <ModalHeader>Add Python Code</ModalHeader>
            <ModalBody className="space-y-4">
              <Select
                label="Type"
                selectedKeys={[newType]}
                onSelectionChange={(keys) => {
                  const selected = Array.from(keys)[0] as "tool" | "workflow";
                  if (selected) setNewType(selected);
                }}
              >
                <SelectItem key="tool">Tool</SelectItem>
                <SelectItem key="workflow">Workflow</SelectItem>
              </Select>

              <Textarea
                label="Description"
                placeholder="What does this code do?"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                minRows={2}
              />

              <Textarea
                label="Python Code"
                placeholder="Paste your raw Python code here..."
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                minRows={10}
                className="font-mono"
              />
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={handleClose}>
                Cancel
              </Button>
              <Button 
                color="primary" 
                onPress={handleSave}
                isLoading={createMutation.isPending}
              >
                Add
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </div>
    </div>
  );
}