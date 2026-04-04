import React, { useEffect, useMemo, useState } from "react";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Chip, ScrollShadow } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { FaCheck, FaSearch, FaGlobe } from "react-icons/fa";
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
    <Modal 
      isOpen={isOpen} 
      onClose={onClose} 
      size="md"
      scrollBehavior="inside"
      classNames={{
        base: "border border-slate-200 shadow-2xl",
        header: "border-b border-slate-100 py-4",
        footer: "border-t border-slate-100 py-3",
      }}
    >
      <ModalContent>
        <ModalHeader className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-slate-100 text-slate-600 rounded-lg">
              <FaGlobe size={16} />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Assign CRS</h3>
          </div>
          <Chip 
            size="sm" 
            variant="flat" 
            color="primary"
            className="font-mono font-bold"
          >
            {selectedCrs}
          </Chip>
        </ModalHeader>
        
        <ModalBody className="p-0 gap-0">
          <div className="px-4 py-3 bg-slate-50/50">
            <Input
              autoFocus
              placeholder="Search by EPSG code or name..."
              variant="bordered"
              size="sm"
              startContent={<FaSearch className="text-slate-400" size={12} />}
              value={searchQuery}
              onValueChange={setSearchQuery}
              classNames={{
                inputWrapper: "bg-white border-slate-200 hover:border-primary/50 focus-within:border-primary shadow-sm transition-colors"
              }}
            />
          </div>

          <ScrollShadow className="max-h-[400px] min-h-[300px]">
            <div className="p-2">
              {searchResults.length > 0 ? (
                searchResults.map((item) => {
                  const isSelected = item.crs === selectedCrs;
                  return (
                    <button
                      key={item.crs}
                      type="button"
                      onClick={() => setSelectedCrs(item.crs)}
                      className={`w-full group flex items-center justify-between rounded-xl px-3 py-2.5 transition-all mb-1 ${
                        isSelected
                          ? "bg-primary/10 text-primary shadow-sm"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`text-[13px] font-bold font-mono tracking-tight shrink-0 ${isSelected ? "text-primary" : "text-slate-900"}`}>
                          {item.crs}
                        </span>
                        <span className={`text-[11px] truncate ${isSelected ? "text-primary/70" : "text-slate-500"}`}>
                          {item.name}
                        </span>
                      </div>
                      {isSelected && (
                        <FaCheck size={10} className="text-primary shrink-0 ml-2" />
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                  <div className="text-slate-300 mb-2">
                    <FaSearch size={24} />
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    {isFetching ? "Searching database..." : "No matching CRS found"}
                  </p>
                </div>
              )}
            </div>
          </ScrollShadow>
        </ModalBody>

        <ModalFooter>
          <Button variant="light" size="sm" className="font-semibold text-slate-500" onPress={onClose}>
            Cancel
          </Button>
          <Button 
            color="primary" 
            size="sm"
            className="font-bold shadow-lg shadow-blue-100 px-6"
            onPress={handleConfirm} 
            isLoading={isSubmitting}
          >
            Confirm Assignment
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
