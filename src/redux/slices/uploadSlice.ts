import {
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { PersistedUploadState, FileProgress } from "../../types/upload.types";

interface UploadSessionsState {
  sessions: Record<string, PersistedUploadState>;
}

const defaultSessionState: PersistedUploadState = {
  phase: "idle",
  uploadPct: 0,
  processingPct: 0,
  processingTasks: [],
  isResuming: false,
  selectedFormat: null,
  primaryExt: null,
  completedGroups: [],
  completedGroupNames: {},
  uploadMs: null,
  totalMs: null,
  fileProgresses: [],
  failedFiles: [],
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
      action: PayloadAction<{ sessionId: string; patch: Partial<PersistedUploadState> }>
    ) => {
      const { sessionId, patch } = action.payload;
      const current = state.sessions[sessionId] || { ...defaultSessionState };
      
      // Automatically compute failedFiles if fileProgresses is changed
      let failedFiles = patch.failedFiles || current.failedFiles || [];
      if (patch.fileProgresses) {
          failedFiles = patch.fileProgresses
            .filter(f => f.status === "failed" || f.status === "cancelled")
            .map(f => f.filename);
      }

      state.sessions[sessionId] = { 
        ...current, 
        ...patch,
        failedFiles 
      };
    },
    
    updateFileProgress: (
      state,
      action: PayloadAction<{ sessionId: string; filename: string; patch: Partial<FileProgress> }>
    ) => {
      const { sessionId, filename, patch } = action.payload;
      const session = state.sessions[sessionId];
      if (!session) return;

      const idx = session.fileProgresses.findIndex(f => f.filename === filename);
      if (idx !== -1) {
        session.fileProgresses[idx] = { ...session.fileProgresses[idx], ...patch };
        
        // Recalculate failedFiles if status changed
        if (patch.status) {
            session.failedFiles = session.fileProgresses
                .filter(f => f.status === "failed" || f.status === "cancelled")
                .map(f => f.filename);
        }
      }
    },

    clearSession: (state, action: PayloadAction<string>) => {
      delete state.sessions[action.payload];
    },
  },
});

export const { setSessionState, updateFileProgress, clearSession } = uploadSlice.actions;
export default uploadSlice.reducer;
