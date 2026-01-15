import { addToast } from "@heroui/react";
import React, { useEffect } from "react";
import { UploadTaskManager } from "../services/UploadTaskManager";
import type { PersistedUploadState } from "../types/upload.types";
import { formatMs } from "../utils/uploadUtils";

const GlobalUploadNotifier: React.FC = () => {
  useEffect(() => {
    const unsub = UploadTaskManager.instance.subscribeGlobal(
      (sessionId: string, state: PersistedUploadState) => {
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
        } else if (state.phase === "failed") {
          addToast({
            title: "Upload Failed",
            description: "Some files failed to upload. Check the upload panel for details.",
            color: "danger",
            timeout: 5000,
          });
        }
        // We generally don't toast on "canceled" as it's a user action
      }
    );

    return () => unsub();
  }, []);

  return null;
};

export default GlobalUploadNotifier;
