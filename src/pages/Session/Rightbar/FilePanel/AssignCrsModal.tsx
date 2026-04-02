import React, { useEffect, useMemo, useState } from "react";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import api from "../../../../axios/Axios";
import { queryKeys } from "../../../../utils/queryKeys";
import type { CrsSearchResponse } from "../../../../types/api.types";
import type { SessionFile } from "../../../../types/session.types";

interface AssignCrsModalProps {
  file: SessionFile | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (file: SessionFile, crs: string) => Promise<void>;
}

export const AssignCrsModal: React.FC<AssignCrsModalProps> = ({
  file,
  isOpen,
  onClose,
  onConfirm,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCrs, setSelectedCrs] = useState("EPSG:4326");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery("");
    setSelectedCrs("EPSG:4326");
  }, [isOpen, file?.asset_id]);

  const { data, isFetching } = useQuery<CrsSearchResponse>({
    queryKey: queryKeys.crsSearch(searchQuery),
    queryFn: async () => {
      const { data } = await api.get("/files/crs/search", { params: { q: searchQuery, limit: 25 } });
      return data;
    },
    enabled: isOpen,
  });

  const options = data?.items || [];
  const searchResults = useMemo(() => options, [options]);
  const selectedOption = useMemo(
    () => options.find((item) => item.crs === selectedCrs) || null,
    [options, selectedCrs]
  );

  const handleConfirm = async () => {
    if (!file) return;
    setIsSubmitting(true);
    try {
      await onConfirm(file, selectedCrs);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} scrollBehavior="inside" size="lg">
      <ModalContent className="w-full p-3">
        <ModalHeader>
          <h3 className="text-md font-semibold">Assign Coordinate System</h3>
        </ModalHeader>
        <ModalBody className="space-y-4">
          <p className="text-sm leading-relaxed text-slate-600">
            {file?.name} needs a CRS before it can finish processing.
          </p>
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Search EPSG
            </div>
            <Input
              placeholder="WGS 84, UTM 43N, 4326..."
              value={searchQuery}
              onValueChange={setSearchQuery}
            />
          </div>

          <div className="max-h-72 min-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
            {searchResults.length > 0 ? (
              searchResults.map((item) => {
                const isSelected = item.crs === selectedCrs;
                return (
                  <button
                    key={item.crs}
                    type="button"
                    onClick={() => setSelectedCrs(item.crs)}
                    className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                      isSelected
                        ? "border-rose-300 bg-rose-50"
                        : "border-transparent bg-white hover:border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <div className="text-sm font-medium text-slate-800">{item.crs}</div>
                    <div className="text-xs text-slate-600">{item.name}</div>
                  </button>
                );
              })
            ) : (
              <div className="px-2 py-3 text-sm text-slate-500">
                {isFetching ? "Searching CRS options..." : "No matching CRS found."}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-rose-700">
              Selected CRS
            </div>
            <div className="mt-2 text-base font-semibold text-slate-800">{selectedCrs}</div>
            {selectedOption?.name && (
              <div className="mt-1 text-sm text-slate-600">{selectedOption.name}</div>
            )}
          </div>
        </ModalBody>
        <ModalFooter className="justify-end gap-2">
          <Button variant="flat" onPress={onClose}>
            Cancel
          </Button>
          <Button color="danger" onPress={handleConfirm} isLoading={isSubmitting} isDisabled={isSubmitting}>
            Assign CRS
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
