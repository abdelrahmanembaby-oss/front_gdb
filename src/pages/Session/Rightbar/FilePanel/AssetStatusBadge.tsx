import React from "react";
import type { SessionFile } from "../../../../types/session.types";

interface AssetStatusBadgeProps {
  file: SessionFile;
}

export const AssetStatusBadge: React.FC<AssetStatusBadgeProps> = ({ file }) => {
  if (file.status === "processing" || file.status === "pending_ingest" || file.status === "scouting") {
    return (
      <span className="px-1.5 py-0 text-[8px] font-bold bg-blue-100 text-blue-700 rounded-sm uppercase tracking-wider">
        {file.status === "pending_ingest" ? "Verifying" : file.status === "scouting" ? "Scanning" : "Processing"}
      </span>
    );
  }

  if (file.status === "failed") {
    return (
      <span className="px-1.5 py-0 text-[8px] font-bold bg-red-100 text-red-700 rounded-sm uppercase tracking-wider">
        Failed
      </span>
    );
  }

  if (file.status !== "action_required") return null;

  return (
    <span className="px-1.5 py-0 text-[8px] font-bold bg-rose-100 text-rose-700 rounded-sm uppercase tracking-wider">
      Needs CRS
    </span>
  );
};
