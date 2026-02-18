import { addToast } from "@heroui/react";
import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../redux/store";
import { clearSession } from "../redux/slices/uploadSlice";
import { useUploadSafetyPolling } from "../hooks/useUploadSafetyPolling";
import type { PersistedUploadState } from "../types/upload.types";

const SessionNotifier: React.FC<{ sessionId: string; state: PersistedUploadState }> = ({ sessionId, state }) => {
  const dispatch = useDispatch();

  // Activate safety polling for this session if it's processing
  useUploadSafetyPolling(sessionId, state);

  useEffect(() => {
    if (state.phase === "done") {
      const count = state.fileProgresses.filter(f => f.status === "completed").length;
      addToast({
        title: "Upload Complete",
        description: `Successfully uploaded ${count} file${count !== 1 ? "s" : ""}.`,
        color: "success",
        timeout: 5000,
      });
      // Don't clear here! UploadPanel needs this state to show the success view.
      // User will clear it by clicking "Finish" in the panel.
    } else if (state.phase === "partial_success") {
      const successCount = state.fileProgresses.filter(f => f.status === "completed" || f.status === "skipped").length;
      const failedCount = state.fileProgresses.filter(f => f.status === "failed").length;
      addToast({
        title: "Partial Upload Success",
        description: `${successCount} file${successCount !== 1 ? "s" : ""} uploaded successfully. ${failedCount} file${failedCount !== 1 ? "s" : ""} failed. Check the upload panel for details.`,
        color: "warning",
        timeout: 7000,
      });
      // Don't clear session yet - user may want to retry failed files
    } else if (state.phase === "failed") {
      addToast({
        title: "Upload Failed",
        description: "All files failed to upload. Check the upload panel for details.",
        color: "danger",
        timeout: 5000,
      });
      // Don't clear here either! Let the user see the error in the panel and click "Clear & Retry".
    }
  }, [state.phase, state.fileProgresses, sessionId, dispatch]);

  return null;
};

const GlobalUploadNotifier: React.FC = () => {
  const sessions = useSelector((state: RootState) => state.upload.sessions);

  return (
    <>
      {Object.entries(sessions).map(([sessionId, state]) => (
        <SessionNotifier key={sessionId} sessionId={sessionId} state={state} />
      ))}
    </>
  );
};

export default GlobalUploadNotifier;
