import { useCallback, useEffect, useRef, useState } from "react";

export const useTableResizer = (containerRef: React.RefObject<HTMLDivElement | null>, isOpen: boolean) => {
  const [tableHeight, setTableHeight] = useState(40);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartYRef = useRef(0);
  const dragStartHeightRef = useRef(40);
  const currentHeightRef = useRef(40);

  useEffect(() => {
    if (containerRef.current) {
      const clamped = Math.min(tableHeight, 50);
      containerRef.current.style.setProperty("--table-panel-height", `${clamped}%`);
      currentHeightRef.current = clamped;
    }
  }, [containerRef, tableHeight]);

  useEffect(() => {
    if (!containerRef.current) return;
    if (isOpen) {
      const clamped = Math.min(tableHeight, 50);
      containerRef.current.style.setProperty("--table-panel-height", `${clamped}%`);
      currentHeightRef.current = clamped;
    } else {
      containerRef.current.style.setProperty("--table-panel-height", "0%");
    }
  }, [containerRef, isOpen]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartYRef.current = e.clientY;
    dragStartHeightRef.current = currentHeightRef.current;
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging || !containerRef.current) return;

    requestAnimationFrame(() => {
      const containerRect = containerRef.current?.getBoundingClientRect();
      if (!containerRect) return;

      const deltaY = dragStartYRef.current - e.clientY;
      const deltaPercent = (deltaY / containerRect.height) * 100;

      let newHeight = dragStartHeightRef.current + deltaPercent;
      newHeight = Math.max(20, Math.min(50, newHeight));

      currentHeightRef.current = newHeight;
      containerRef.current?.style.setProperty("--table-panel-height", `${newHeight}%`);
    });
  }, [containerRef, isDragging]);

  const handleMouseUp = useCallback(() => {
    if (isDragging) {
      setIsDragging(false);
      setTableHeight(currentHeightRef.current);
    }
  }, [isDragging]);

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
    isDragging,
    handleMouseDown,
  };
};
