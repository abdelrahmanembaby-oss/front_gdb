import React from "react";
import { useSelector } from "react-redux";
import type { RootState } from "../redux/store";
import { useUploadSafetyPolling } from "../hooks/useUploadSafetyPolling";
import type { PersistedUploadState } from "../types/upload.types";

const SessionPoller: React.FC<{ sessionId: string; state: PersistedUploadState }> = ({ sessionId, state }) => {
  useUploadSafetyPolling(sessionId, state);
  return null;
};

const GlobalUploadNotifier: React.FC = () => {
  const sessions = useSelector((state: RootState) => state.upload.sessions);

  return (
    <>
      {Object.entries(sessions).map(([sessionId, state]) => (
        <SessionPoller key={sessionId} sessionId={sessionId} state={state} />
      ))}
    </>
  );
};

export default GlobalUploadNotifier;
