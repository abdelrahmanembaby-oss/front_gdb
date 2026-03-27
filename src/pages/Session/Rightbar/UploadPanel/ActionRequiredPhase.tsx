import React from "react";
import { Button } from "@heroui/react";
import { FiAlertTriangle } from "react-icons/fi";

interface ActionRequiredPhaseProps {
  errorMessage?: string | null;
  onDismiss: () => void;
  onOpenCatalog: () => void;
}

export const ActionRequiredPhase: React.FC<ActionRequiredPhaseProps> = ({
  errorMessage,
  onDismiss,
  onOpenCatalog,
}) => {
  return (
    <div className="py-6">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <FiAlertTriangle size={22} />
      </div>
      <div className="mt-4 text-center">
        <h3 className="text-base font-semibold text-slate-800">CRS Needed</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {errorMessage || "This upload needs a coordinate system before it can finish."}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Open the Data Catalog, select the asset, and assign a CRS to resume processing.
        </p>
      </div>
      <div className="mt-5 flex justify-center gap-2">
        <Button variant="flat" onPress={onDismiss}>
          Close
        </Button>
        <Button color="danger" onPress={onOpenCatalog}>
          Open Data Catalog
        </Button>
      </div>
    </div>
  );
};
