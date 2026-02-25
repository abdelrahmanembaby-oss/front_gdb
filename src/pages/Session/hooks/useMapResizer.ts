import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectIsExpanded, setIsExpanded, toggleExpanded } from "@/redux/slices/mapSlice";

export const useMapResizer = (containerRef: React.RefObject<HTMLDivElement | null>) => {
  const dispatch = useDispatch();
  const isMapExpanded = useSelector(selectIsExpanded);
  
  const [mapHeight, setMapHeight] = useState(60);
  const [isDragging, setIsDragging] = useState(false);
  
  const dragStartYRef = useRef(0);
  const dragStartHeightRef = useRef(60);
  const currentHeightRef = useRef(60);
  
  const [shouldRenderMap, setShouldRenderMap] = useState(false);

  // Initialize CSS variable on mount or expanded change
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.style.setProperty("--map-panel-height", `${mapHeight}%`);
      currentHeightRef.current = mapHeight;
    }
  }, [containerRef]);

  // Sync shouldRenderMap with isMapExpanded but with a delay for closing animation
  useEffect(() => {
    if (isMapExpanded) {
      setShouldRenderMap(true);
    } else {
      const timer = setTimeout(() => {
        setShouldRenderMap(false);
      }, 300); // Wait for 0.2s transition plus buffer
      return () => clearTimeout(timer);
    }
  }, [isMapExpanded]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      dragStartYRef.current = e.clientY;
      dragStartHeightRef.current = currentHeightRef.current;

      if (!isMapExpanded) {
        dispatch(setIsExpanded(true));
      }
    },
    [isMapExpanded, dispatch]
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
        newHeight = Math.max(10, Math.min(90, newHeight));

        currentHeightRef.current = newHeight;
        containerRef.current?.style.setProperty("--map-panel-height", `${newHeight}%`);
      });
    },
    [isDragging, containerRef]
  );

  const handleMouseUp = useCallback(() => {
    if (isDragging) {
      setIsDragging(false);
      setMapHeight(currentHeightRef.current);
    }
  }, [isDragging]);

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
    isDragging,
    isMapExpanded,
    shouldRenderMap,
    handleMouseDown,
    toggleMap
  };
};
