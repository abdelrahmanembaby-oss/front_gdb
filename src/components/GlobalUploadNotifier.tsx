import { addToast } from "@heroui/react";
import React, { useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "../redux/store";
import { formatMs } from "../utils/uploadUtils";

const GlobalUploadNotifier: React.FC = () => {
  const sessions = useSelector((state: RootState) => state.upload.sessions);
  const notifiedSessions = useRef<Record<string, string>>({}); // sessionId -> lastPhaseNotified

  useEffect(() => {
    Object.entries(sessions).forEach(([sessionId, state]) => {
      const lastPhase = notifiedSessions.current[sessionId];
      
      if (state.phase === lastPhase) return;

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
        notifiedSessions.current[sessionId] = state.phase;
      } else if (state.phase === "failed") {
        addToast({
          title: "Upload Failed",
          description: "Some files failed to upload. Check the upload panel for details.",
          color: "danger",
          timeout: 5000,
        });
        notifiedSessions.current[sessionId] = state.phase;
      } else if (state.phase === "canceled") {
          notifiedSessions.current[sessionId] = state.phase;
      }
    });
  }, [sessions]);

  return null;
};

export default GlobalUploadNotifier;
