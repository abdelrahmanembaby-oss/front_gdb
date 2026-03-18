import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectIsExpanded, selectIsTableExpanded, setIsExpanded, toggleExpanded } from "@/redux/slices/mapSlice";

export const useDrawerLayout = (containerRef: React.RefObject<HTMLDivElement | null>) => {
  const dispatch = useDispatch();
  const isMapExpanded = useSelector(selectIsExpanded);
  const isTableExpanded = useSelector(selectIsTableExpanded);

  const [mapHeight, setMapHeight] = useState(60);
  const [tableHeight, setTableHeight] = useState(40);
  const [activeDrag, setActiveDrag] = useState<"map" | "table" | null>(null);
  
  // 🚀 Keep drawers mounted once opened to allow smooth closing animations
  const [hasMapBeenOpened, setHasMapBeenOpened] = useState(isMapExpanded);
  const [hasTableBeenOpened, setHasTableBeenOpened] = useState(isTableExpanded);

  useEffect(() => {
    if (isMapExpanded) setHasMapBeenOpened(true);
  }, [isMapExpanded]);

  useEffect(() => {
    if (isTableExpanded) setHasTableBeenOpened(true);
  }, [isTableExpanded]);

  // Use refs for the animation loop to ensure zero-latency
  const mapHeightRef = useRef(60);
  const tableHeightRef = useRef(40);
  
  // 🚀 Grab Offset: Remembers where you clicked on the handle to prevent jumping
  const dragOffsetRef = useRef(0);

  // Initialization
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.style.setProperty("--map-panel-height", `${mapHeightRef.current}%`);
      containerRef.current.style.setProperty("--table-panel-height", `${tableHeightRef.current}%`);
    }
  }, [containerRef]);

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

    setActiveDrag(type);
    if (type === "map" && !isMapExpanded) {
      dispatch(setIsExpanded(true));
    }
  }, [isMapExpanded, dispatch, containerRef]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!activeDrag || !containerRef.current) return;

    requestAnimationFrame(() => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      // 🚀 Absolute Coordinate Logic with Grab Offset correction
      const mousePosPercent = ((e.clientY - rect.top) / rect.height) * 100;
      const correctedPos = mousePosPercent - dragOffsetRef.current;

      if (activeDrag === "map") {
        // Map grows from top down (mousePosPercent is the height)
        let newMapHeight = Math.max(30, Math.min(90, correctedPos));
        
        if (isTableExpanded) {
          const tableTopBoundary = 100 - tableHeightRef.current;
          // 🚀 Collision: Map only pushes if it CROSSES the Table top
          if (newMapHeight > tableTopBoundary) {
            const pushedTableHeight = Math.max(30, 100 - newMapHeight);
            tableHeightRef.current = pushedTableHeight;
            newMapHeight = 100 - pushedTableHeight;
          }
        }
        mapHeightRef.current = newMapHeight;
      } else {
        // Table drag (Bottom-up): height is (100 - mousePosPercent)
        let newTableHeight = Math.max(30, Math.min(90, 100 - correctedPos));

        if (isMapExpanded) {
          const mapBottomBoundary = mapHeightRef.current;
          const tableTop = 100 - newTableHeight;
          // 🚀 Collision: Table only pushes if it CROSSES the Map bottom
          if (tableTop < mapBottomBoundary) {
            const pushedMapHeight = Math.max(30, tableTop);
            mapHeightRef.current = pushedMapHeight;
            newTableHeight = 100 - pushedMapHeight;
          }
        }
        tableHeightRef.current = newTableHeight;
      }

      // 🚀 Direct DOM update for buttery smooth performance
      containerRef.current?.style.setProperty("--map-panel-height", `${mapHeightRef.current}%`);
      containerRef.current?.style.setProperty("--table-panel-height", `${tableHeightRef.current}%`);
    });
  }, [activeDrag, containerRef, isMapExpanded, isTableExpanded]);

  const handleMouseUp = useCallback(() => {
    if (activeDrag) {
      setActiveDrag(null);
      // Sync React state at the end of drag
      setMapHeight(mapHeightRef.current);
      setTableHeight(tableHeightRef.current);
    }
  }, [activeDrag]);

  useEffect(() => {
    if (activeDrag) {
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
  }, [activeDrag, handleMouseMove, handleMouseUp]);

  return {
    mapHeight,
    tableHeight,
    isDragging: !!activeDrag,
    handleMapMouseDown: handleMouseDown("map"),
    handleTableMouseDown: handleMouseDown("table"),
    toggleMap: () => dispatch(toggleExpanded()),
    shouldRenderMap: hasMapBeenOpened,
    shouldRenderTable: hasTableBeenOpened,
  };
};
