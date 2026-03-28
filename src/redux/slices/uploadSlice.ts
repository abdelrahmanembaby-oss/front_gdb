import {
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { UploadSessionState } from "../../types/upload.types";

interface UploadSessionsState {
  sessions: Record<string, UploadSessionState>;
}

const defaultSessionState: UploadSessionState = {
  localPhase: "idle",
  assetIds: [],
  uploadPct: 0,
  processingPct: 0,
  processingTasks: [],
  taskProgresses: {},
  taskStatuses: {},
  selectedFormat: null,
  primaryExt: null,
  fileProgresses: [],
  startTime: null,
  duration: null,
  errorCode: null,
  errorMessage: null,
  errorDetails: null,
};

const initialState: UploadSessionsState = {
  sessions: {},
};

const uploadSlice = createSlice({
  name: "upload",
  initialState,
  reducers: {
    setSessionState: (
      state,
      action: PayloadAction<{ sessionId: string; patch: Partial<UploadSessionState> }>
    ) => {
      const { sessionId, patch } = action.payload;
      const current = state.sessions[sessionId] || { ...defaultSessionState };

      state.sessions[sessionId] = {
        ...current,
        ...patch,
      };
    },
    
    clearSession: (state, action: PayloadAction<string>) => {
      delete state.sessions[action.payload];
    },
  },
});

export const { setSessionState, clearSession } = uploadSlice.actions;
export default uploadSlice.reducer;
