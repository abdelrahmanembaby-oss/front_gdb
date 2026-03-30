import {
  Button,
  Chip,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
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
import { FaClock, FaShieldAlt } from "react-icons/fa";
import api from "../../axios/Axios";
import type {
  Dependency,
  DependencyUsageLog,
  PaginatedDependencyUsageLogResponse,
} from "../../types/api.types";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  dependency: Dependency | null;
  page: number;
  setPage: (page: number) => void;
};

export default function DependencyLogsModal({
  isOpen,
  onClose,
  dependency,
  page,
  setPage,
}: Props) {
  const pageSize = 10;

  const { data, isFetching } = useQuery({
    queryKey: ["dependency-logs", dependency?.id, page, pageSize],
    queryFn: async () => {
      if (!dependency?.id) return null;
      const res = await api.get<PaginatedDependencyUsageLogResponse>(
        `/admin/dependencies/${dependency.id}/logs`,
        {
          params: {
            page,
            page_size: pageSize,
          },
        }
      );
      return res.data;
    },
    enabled: isOpen && !!dependency?.id,
  });

  const getActionColor = (
    action: string
  ): "success" | "danger" | "primary" | "warning" => {
    switch (action) {
      case "install_success":
        return "success";
      case "install_failed":
        return "danger";
      case "blocked_rejected":
        return "danger";
      case "already_present":
        return "primary";
      default:
        return "warning";
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="5xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <FaClock className="text-primary" />
            <span>Install Instances: {dependency?.name || "Dependency"}</span>
          </div>

          {dependency?.rejection_reason && (
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
              <FaShieldAlt className="mt-0.5 shrink-0" />
              <span>
                <strong>Rejection Reason:</strong> {dependency.rejection_reason}
              </span>
            </div>
          )}
        </ModalHeader>

        <ModalBody>
          <Table
            aria-label="Dependency usage logs"
            removeWrapper
            classNames={{
              th: "bg-slate-800 text-white font-bold uppercase text-[11px]",
              td: "py-3 text-slate-700 align-top",
            }}
          >
            <TableHeader>
            <TableColumn>Action</TableColumn>
            <TableColumn>Task / Prompt</TableColumn>
            <TableColumn>Code Context</TableColumn>
            <TableColumn>Version</TableColumn>
            <TableColumn>Notes</TableColumn>
            <TableColumn>Installed At</TableColumn>
          </TableHeader>

            <TableBody
              items={data?.items || []}
              emptyContent={
                isFetching
                  ? "Loading install instances..."
                  : "No install logs found for this dependency."
              }
            >
              {(item: DependencyUsageLog) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Chip
                      size="sm"
                      variant="flat"
                      color={getActionColor(item.action)}
                      className="font-bold text-[10px] uppercase"
                    >
                      {item.action.replaceAll("_", " ")}
                    </Chip>
                  </TableCell>

                  <TableCell>
                    <span className="text-sm">{item.purpose || "—"}</span>
                  </TableCell>

                  <TableCell>
                    <div className="max-w-[360px] whitespace-pre-wrap break-words text-xs text-slate-500">
                      {item.prompt_excerpt || "—"}
                    </div>
                  </TableCell>

                  <TableCell>
                    <span className="font-mono text-xs text-slate-500">
                      {item.version_hint || "—"}
                    </span>
                  </TableCell>

                  <TableCell>
                    <span className="text-xs text-danger-600">
                      {item.blocked_reason || "—"}
                    </span>
                  </TableCell>

                  <TableCell>
                    <span className="text-xs text-slate-400">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {isFetching && (
            <div className="space-y-3 py-2">
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          )}

          {data && data.total > pageSize && (
            <div className="mt-4 flex justify-center">
              <Pagination
                total={Math.ceil(data.total / pageSize)}
                page={page}
                showControls
                onChange={setPage}
              />
            </div>
          )}
        </ModalBody>

        <ModalFooter>
          <Button variant="flat" onPress={onClose}>
            Close
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}