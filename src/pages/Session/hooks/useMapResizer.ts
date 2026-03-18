import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectIsExpanded, setIsExpanded, toggleExpanded, selectIsTableExpanded } from "@/redux/slices/mapSlice";

export const useMapResizer = (
  containerRef: React.RefObject<HTMLDivElement | null>,
  mapHeightRef: React.MutableRefObject<number>,
  tableHeightRef: React.MutableRefObject<number>
) => {
  const dispatch = useDispatch();
  const isMapExpanded = useSelector(selectIsExpanded);
  const isTableExpanded = useSelector(selectIsTableExpanded);
  
  const [mapHeight, setMapHeight] = useState(mapHeightRef.current);
  const [isDragging, setIsDragging] = useState(false);
  
  const dragStartYRef = useRef(0);
  const dragStartHeightRef = useRef(mapHeightRef.current);

  // Initialize CSS variable on mount
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.style.setProperty("--map-panel-height", `${mapHeightRef.current}%`);
    }
  }, [containerRef]);

  // Mount MapDrawer once and keep it mounted — CSS height:0 handles visual hiding.
  // Unmounting destroys tile cache, map effects, and pending zoom listeners,
  // which breaks zoom-to-layer when triggered while the drawer is closed.
  useEffect(() => {
    if (isMapExpanded) {
      setShouldRenderMap(true);
    }
  }, [isMapExpanded]);

  const [shouldRenderMap, setShouldRenderMap] = useState(isMapExpanded);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      dragStartYRef.current = e.clientY;
      dragStartHeightRef.current = mapHeightRef.current;

      if (!isMapExpanded) {
        dispatch(setIsExpanded(true));
      }
    },
    [isMapExpanded, dispatch, mapHeightRef]
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      requestAnimationFrame(() => {
        const containerRect = containerRef.current?.getBoundingClientRect();
        if (!containerRect) return;

        const deltaY = e.clientY - dragStartYRef.current;
        const deltaPercent = (deltaY / containerRect.height) * 100;

        let newHeight = dragStartHeightRef.current + deltaPercent;

        // 🚀 Dynamic Constraints: 90% if alone, 70% if shared
        const maxHeight = isTableExpanded ? 70 : 90;
        newHeight = Math.max(30, Math.min(maxHeight, newHeight));

        if (isTableExpanded) {
          // 🚀 Precision Collision: Use a 0.1% buffer to prevent jitter
          const tableTopBoundary = 100 - tableHeightRef.current;
          if (newHeight > tableTopBoundary - 0.1) {
            const pushedTableHeight = 100 - newHeight;
            tableHeightRef.current = Math.max(30, pushedTableHeight);
            containerRef.current?.style.setProperty("--table-panel-height", `${tableHeightRef.current}%`);

            // Re-cap Map if it hits the Table's floor
            if (newHeight > (100 - tableHeightRef.current)) {
                newHeight = 100 - tableHeightRef.current;
            }
          }
        }

        mapHeightRef.current = newHeight;
        containerRef.current?.style.setProperty("--map-panel-height", `${newHeight}%`);
      });
    },
    [isDragging, containerRef, isTableExpanded, mapHeightRef, tableHeightRef]
  );

  const handleMouseUp = useCallback(() => {
    if (isDragging) {
      setIsDragging(false);
      setMapHeight(mapHeightRef.current);
    }
  }, [isDragging, mapHeightRef]);

  const toggleMap = useCallback(() => dispatch(toggleExpanded()), [dispatch]);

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
    mapHeight,
    setMapHeight,
    isDragging,
    isMapExpanded,
    shouldRenderMap,
    handleMouseDown,
    toggleMap,
  };
};
