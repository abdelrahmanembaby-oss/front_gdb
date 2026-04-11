import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { toggleTable } from "@/redux/slices/mapSlice";
import { FiX } from "react-icons/fi";
import { Button, Skeleton } from "@heroui/react";

import { selectActivePanel } from "@/redux/slices/sessionSlice";

const TableDrawer = React.lazy(() => import("./TableDrawer"));

interface TableSectionProps {
  isTableExpanded: boolean;
  shouldRenderTable: boolean;
  handleMouseDown: (e: React.MouseEvent) => void;
}

export const TableSection: React.FC<TableSectionProps> = ({
  isTableExpanded,
  shouldRenderTable,
  handleMouseDown,
}) => {
  const dispatch = useDispatch();
  const activePanel = useSelector(selectActivePanel);

  // Rightbar: 56px (sidebar) + 320px (panel if active)
  const rightOffset = activePanel ? 376 : 56;

  return (
    <>
      <div
        className="absolute bottom-0 left-0 z-40 bg-white shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] border-t border-gray-200"
        style={{
          right: `${rightOffset}px`,
          height: isTableExpanded ? `var(--table-panel-height, 40%)` : "0%",
          transition: `var(--drawer-transition, height 0.2s ease-in-out, right 0.2s ease-in-out)`,
          overflow: "hidden",
          // Stay visible for the full close animation before hiding
          visibility: isTableExpanded || shouldRenderTable ? "visible" : "hidden",
        }}
      >
        {isTableExpanded && (
          <div
            className="z-[70] absolute top-0 left-0 right-0 h-1 cursor-ns-resize flex items-center justify-center group"
            onMouseDown={handleMouseDown}
          >
            {/* 🚀 Crisp 2px highlight bar during drag */}
            <div className="absolute inset-x-0 top-0 h-[2px] bg-blue-400/0 active:bg-blue-400/40 group-active:bg-blue-400/40 transition-colors" />

            <div className="w-16 h-1.5 bg-gray-300 rounded-full group-hover:bg-gray-500 transition-colors duration-200 z-10"></div>
          </div>
        )}

        {shouldRenderTable && (
          <React.Suspense
            fallback={
              <div className="h-full w-full bg-white flex flex-col overflow-hidden">
                <div className="flex-shrink-0 h-9 flex items-center bg-slate-50 border-b border-slate-200 px-4" />
                <div className="flex-1 flex flex-col p-6 space-y-4">
                  <Skeleton className="h-6 w-1/3 rounded-md bg-slate-100" />
                  <Skeleton className="h-4 w-full rounded-md bg-slate-100" />
                  <Skeleton className="h-4 w-5/6 rounded-md bg-slate-100" />
                </div>
              </div>
            }
          >
            <TableDrawer />
          </React.Suspense>
        )}

        {/* Close Button overlaying the drawer content */}
        {isTableExpanded && (
          <Button
            isIconOnly
            size="sm"
            variant="flat"
            className="absolute top-0 right-0 z-[60] bg-white/90 backdrop-blur-sm hover:bg-white rounded-none rounded-bl-lg"
            onPress={() => dispatch(toggleTable())}
          >
            <FiX size={18} className="text-gray-600" />
          </Button>
        )}
      </div>
    </>
  );
};

export default TableSection;
