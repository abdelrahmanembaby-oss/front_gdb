import { createContext, useContext, ReactNode } from "react";
import type { SessionFile } from "../../../../types/session.types";
import type { MapConfig } from "../../../../types/map.types";

interface FilePanelContextType {
  onViewTable: (file: SessionFile) => void;
  onViewTableForMap: (map: MapConfig) => void;
  onViewMetadata: (file: SessionFile) => void;
  onDownload: (file: SessionFile) => void;
  onRename: (file: SessionFile) => void;
  onRenameMap: (map: MapConfig) => void;
  onDelete: (file: SessionFile) => void;
  onAssignCrs: (file: SessionFile) => void;
}

const FilePanelContext = createContext<FilePanelContextType | undefined>(undefined);

export const FilePanelProvider = ({
  children,
  value,
}: {
  children: ReactNode;
  value: FilePanelContextType;
}) => {
  return (
    <FilePanelContext.Provider value={value}>
      {children}
    </FilePanelContext.Provider>
  );
};

export const useFilePanelContext = () => {
  const context = useContext(FilePanelContext);
  if (context === undefined) {
    throw new Error("useFilePanelContext must be used within a FilePanelProvider");
  }
  return context;
};
