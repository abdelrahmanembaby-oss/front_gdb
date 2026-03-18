import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectIsTableExpanded, selectIsExpanded } from "@/redux/slices/mapSlice";

export const useTableResizer = (
  containerRef: React.RefObject<HTMLDivElement | null>,
  mapHeightRef: React.MutableRefObject<number>,
  tableHeightRef: React.MutableRefObject<number>
) => {
  const dispatch = useDispatch();
  const isTableExpanded = useSelector(selectIsTableExpanded);
  const isMapExpanded = useSelector(selectIsExpanded);
  
  const [tableHeight, setTableHeight] = useState(tableHeightRef.current);
  const [isDragging, setIsDragging] = useState(false);
  
  const dragStartYRef = useRef(0);
  const dragStartHeightRef = useRef(tableHeightRef.current);

  // Initialize CSS variable on mount
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.style.setProperty("--table-panel-height", `${tableHeightRef.current}%`);
    }
  }, [containerRef]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      dragStartYRef.current = e.clientY;
      dragStartHeightRef.current = tableHeightRef.current;
    },
    [tableHeightRef]
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      requestAnimationFrame(() => {
        const containerRect = containerRef.current?.getBoundingClientRect();
        if (!containerRect) return;

        const deltaY = e.clientY - dragStartYRef.current;
        const deltaPercent = (deltaY / containerRect.height) * 100;

        // For bottom drawer, moving UP (negative delta) INCREASES height
        let newHeight = dragStartHeightRef.current - deltaPercent;
        
        // 🚀 Dynamic Constraints: 90% if alone, 70% if shared
        const maxHeight = isMapExpanded ? 70 : 90;
        newHeight = Math.max(30, Math.min(maxHeight, newHeight));

        // Co-resizing constraint: 
        // If Table is expanding and pushing into Map's space
        if (isMapExpanded) {
          // 🚀 Precision Collision: Use a 0.1% buffer
          const tableTopBoundary = 100 - newHeight;
          if (tableTopBoundary < mapHeightRef.current + 0.1) {
            const pushedMapHeight = tableTopBoundary;
            mapHeightRef.current = Math.max(30, pushedMapHeight);
            containerRef.current?.style.setProperty("--map-panel-height", `${mapHeightRef.current}%`);

            // Final check to prevent Table from going past Map's minimum
            if ((100 - newHeight) < mapHeightRef.current) {
                newHeight = 100 - mapHeightRef.current;
            }
          }
        }

        tableHeightRef.current = newHeight;
        containerRef.current?.style.setProperty("--table-panel-height", `${newHeight}%`);
      });
    },
    [isDragging, containerRef, isMapExpanded, mapHeightRef, tableHeightRef]
  );

  const handleMouseUp = useCallback(() => {
    if (isDragging) {
      setIsDragging(false);
      setTableHeight(tableHeightRef.current);
    }
  }, [isDragging, tableHeightRef]);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "ns-resize";
      document.body.style.userSelect = "none";

      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return {
    tableHeight,
    setTableHeight,
    isDragging,
    isTableExpanded,
    handleMouseDown,
  };
};
