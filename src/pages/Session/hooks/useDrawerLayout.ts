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
  
  // Keep the map mounted once opened so MapLibre state survives drawer toggles.
  const [hasMapBeenOpened, setHasMapBeenOpened] = useState(isMapExpanded);

  // 🚀 STABLE STATE REFS: Access latest state inside mousemove without re-binding listeners
  const expansionStateRef = useRef({ isMapExpanded, isTableExpanded });
  
  useEffect(() => {
    expansionStateRef.current = { isMapExpanded, isTableExpanded };
    if (isMapExpanded) setHasMapBeenOpened(true);
  }, [isMapExpanded, isTableExpanded]);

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
    if (type === "map" && !expansionStateRef.current.isMapExpanded) {
      dispatch(setIsExpanded(true));
    }
  }, [dispatch, containerRef]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!activeDrag || !containerRef.current) return;

    requestAnimationFrame(() => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const { isMapExpanded: mapExp, isTableExpanded: tableExp } = expansionStateRef.current;

      // 🚀 Absolute Coordinate Logic with Grab Offset correction
      const mousePosPercent = ((e.clientY - rect.top) / rect.height) * 100;
      const correctedPos = mousePosPercent - dragOffsetRef.current;

      if (activeDrag === "map") {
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
  }, [activeDrag, containerRef]); // 🚀 NO REDUX DEPENDENCIES HERE = STABLE LISTENER

  const handleMouseUp = useCallback(() => {
    if (activeDrag) {
      setActiveDrag(null);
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
  };
};
