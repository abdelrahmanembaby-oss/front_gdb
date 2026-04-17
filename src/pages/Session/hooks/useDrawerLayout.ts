import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectIsExpanded, selectIsTableExpanded, setIsExpanded, toggleExpanded } from "@/redux/slices/mapSlice";

export const useDrawerLayout = (containerRef: React.RefObject<HTMLDivElement | null>) => {
  const dispatch = useDispatch();
  const isMapExpanded = useSelector(selectIsExpanded);
  const isTableExpanded = useSelector(selectIsTableExpanded);

  // Keep the map mounted once opened so MapLibre state survives drawer toggles AND session switches.
  const [hasMapBeenOpened, setHasMapBeenOpened] = useState(isMapExpanded);

  // Keep the table mounted for the duration of its close animation (200ms)
  // so the CSS height transition plays before the element disappears.
  const [shouldRenderTable, setShouldRenderTable] = useState(isTableExpanded);
  const tableCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 🚀 STABLE STATE REFS: Access latest state inside mousemove without re-binding listeners
  const expansionStateRef = useRef({ isMapExpanded, isTableExpanded });

  useEffect(() => {
    expansionStateRef.current = { isMapExpanded, isTableExpanded };
    if (isMapExpanded && !hasMapBeenOpened) setHasMapBeenOpened(true);

    if (isTableExpanded) {
      // Opening — show immediately, cancel any pending hide
      if (tableCloseTimerRef.current) clearTimeout(tableCloseTimerRef.current);
      setShouldRenderTable(true);
    } else {
      // Closing — keep rendered until transition finishes (must match animation duration)
      tableCloseTimerRef.current = setTimeout(() => setShouldRenderTable(false), 220);
    }
  }, [isMapExpanded, isTableExpanded]);

  // Use refs for the animation loop to ensure zero-latency
  const mapHeightRef = useRef(60);
  const tableHeightRef = useRef(40);
  const activeDragRef = useRef<"map" | "table" | null>(null);

  // 🚀 Grab Offset: Remembers where you clicked on the handle to prevent jumping
  const dragOffsetRef = useRef(0);

  // Initialization
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.style.setProperty("--map-panel-height", `${mapHeightRef.current}%`);
      containerRef.current.style.setProperty("--table-panel-height", `${tableHeightRef.current}%`);
      containerRef.current.style.setProperty("--drawer-transition", "height 0.2s ease-in-out, right 0.2s ease-in-out");
    }
  }, [containerRef]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!activeDragRef.current || !containerRef.current) return;

    requestAnimationFrame(() => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const { isMapExpanded: mapExp, isTableExpanded: tableExp } = expansionStateRef.current;

      // 🚀 Absolute Coordinate Logic with Grab Offset correction
      const mousePosPercent = ((e.clientY - rect.top) / rect.height) * 100;
      const correctedPos = mousePosPercent - dragOffsetRef.current;

      if (activeDragRef.current === "map") {
        // Map grows from top down
        let newMapHeight = Math.max(30, Math.min(tableExp ? 70 : 90, correctedPos));

        if (tableExp) {
          const tableTopBoundary = 100 - tableHeightRef.current;
          if (newMapHeight > tableTopBoundary) {
            const pushedTableHeight = Math.max(30, 100 - newMapHeight);
            tableHeightRef.current = pushedTableHeight;
            newMapHeight = 100 - pushedTableHeight;
          }
        }
        mapHeightRef.current = newMapHeight;
      } else {
        // Table drag (Bottom-up)
        let newTableHeight = Math.max(30, Math.min(mapExp ? 70 : 90, 100 - correctedPos));

        if (mapExp) {
          const mapBottomBoundary = mapHeightRef.current;
          const tableTop = 100 - newTableHeight;
          if (tableTop < mapBottomBoundary) {
            const pushedMapHeight = Math.max(30, tableTop);
            mapHeightRef.current = pushedMapHeight;
            newTableHeight = 100 - pushedMapHeight;
          }
        }
        tableHeightRef.current = newTableHeight;
      }

      // 🚀 Direct DOM update for performance
      containerRef.current?.style.setProperty("--map-panel-height", `${mapHeightRef.current}%`);
      containerRef.current?.style.setProperty("--table-panel-height", `${tableHeightRef.current}%`);
    });
  }, [containerRef]);

  const handleMouseUp = useCallback(() => {
    if (activeDragRef.current) {
      activeDragRef.current = null;
      document.body.classList.remove("is-dragging-drawers");
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (containerRef.current) {
        containerRef.current.style.setProperty("--drawer-transition", "height 0.2s ease-in-out, right 0.2s ease-in-out");
      }
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    }
  }, [handleMouseMove, containerRef]);

  const handleMouseDown = useCallback((type: "map" | "table") => (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mousePosPercent = ((e.clientY - rect.top) / rect.height) * 100;

    // Calculate how far the mouse is from the current boundary
    if (type === "map") {
      dragOffsetRef.current = mousePosPercent - mapHeightRef.current;
    } else {
      dragOffsetRef.current = mousePosPercent - (100 - tableHeightRef.current);
    }

    activeDragRef.current = type;
    document.body.classList.add("is-dragging-drawers");
    document.body.style.cursor = "ns-resize";
    document.body.style.userSelect = "none";
    if (containerRef.current) {
      containerRef.current.style.setProperty("--drawer-transition", "none");
    }

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    if (type === "map" && !expansionStateRef.current.isMapExpanded) {
      dispatch(setIsExpanded(true));
    }
  }, [dispatch, containerRef, handleMouseMove, handleMouseUp]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.classList.remove("is-dragging-drawers");
    };
  }, [handleMouseMove, handleMouseUp]);

  return {
    handleMapMouseDown: handleMouseDown("map"),
    handleTableMouseDown: handleMouseDown("table"),
    toggleMap: () => dispatch(toggleExpanded()),
    shouldRenderMap: hasMapBeenOpened,
    shouldRenderTable,
  };
};
