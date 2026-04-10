import { useEffect, useContext } from "react";
import { useDispatch } from "react-redux";
import { SSEContext } from "../context/SSEContext/SSEContext";
import { SSEEventType } from "../constants/sseEvents";
import { handleThematicUpdateTask } from "../redux/slices/mapSlice";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Hook to listen for background GIS task completion events via SSE
 * and trigger notifications or UI updates.
 */
export const useGisTaskNotifications = () => {
  const { subscribe } = useContext(SSEContext);
  const dispatch = useDispatch();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!subscribe) return;

    const unsubscribe = subscribe((event) => {
      if (event.event_type === SSEEventType.TASK_STATE) {
        const task = event.data;
        
        // Handle thematic update tasks
        if (task.name === "update_thematic_style") {
          dispatch(handleThematicUpdateTask({ task, queryClient }) as any);
        }
        
        // Handle other GIS tasks here in the future
      }
    });

    return () => unsubscribe();
  }, [subscribe, dispatch, queryClient]);
};
