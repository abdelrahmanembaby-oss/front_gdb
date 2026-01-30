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
  toastNotified: false,
  lastUpdated: Date.now(),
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
        failedFiles,
        lastUpdated: Date.now() // Update timestamp on every state change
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

    cleanupStaleSessions: (state) => {
      const now = Date.now();
      const STALE_THRESHOLD = 24 * 60 * 60 * 1000; // 24 hours

      Object.entries(state.sessions).forEach(([sessionId, session]) => {
        const age = now - (session.lastUpdated || 0);
        const isTerminal = ["done", "failed", "canceled"].includes(session.phase);

        // Auto-cleanup terminal sessions older than 24 hours
        if (isTerminal && age > STALE_THRESHOLD) {
          delete state.sessions[sessionId];
        }
      });
    },
  },
});

export const { setSessionState, updateFileProgress, clearSession, cleanupStaleSessions } = uploadSlice.actions;
export default uploadSlice.reducer;
