import { addToast } from "@heroui/react";
import React, { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../redux/store";
import { formatMs } from "../utils/uploadUtils";
import { setSessionState, cleanupStaleSessions } from "../redux/slices/uploadSlice";

const GlobalUploadNotifier: React.FC = () => {
  const sessions = useSelector((state: RootState) => state.upload.sessions);
  const dispatch = useDispatch();
  const hasCleanedUp = useRef(false);

  // Cleanup stale sessions on mount (once per app load)
  useEffect(() => {
    if (!hasCleanedUp.current) {
      dispatch(cleanupStaleSessions());
      hasCleanedUp.current = true;
    }
  }, [dispatch]);

  useEffect(() => {
    Object.entries(sessions).forEach(([sessionId, state]) => {
      // Skip if already notified (prevents duplicate toasts on page refresh)
      if (state.toastNotified) return;

      if (state.phase === "done") {
        const count = state.completedGroups.length;
        const duration = state.totalMs ? formatMs(state.totalMs) : "";
        addToast({
          title: "Upload Complete",
          description: `Successfully uploaded ${count} file${count !== 1 ? "s" : ""
            }${duration ? ` in ${duration}` : ""}.`,
          color: "success",
          timeout: 5000,
        });
        // Mark as notified in Redux (persisted to survive refresh)
        dispatch(setSessionState({ sessionId, patch: { toastNotified: true } }));
      } else if (state.phase === "failed") {
        addToast({
          title: "Upload Failed",
          description: "Some files failed to upload. Check the upload panel for details.",
          color: "danger",
          timeout: 5000,
        });
        dispatch(setSessionState({ sessionId, patch: { toastNotified: true } }));
      }
    });
  }, [sessions, dispatch]);

  return null;
};

export default GlobalUploadNotifier;
