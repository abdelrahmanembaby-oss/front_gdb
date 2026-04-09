import {
  createSelector,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { PanelType } from "../../types/ui.types";
import type { LLMModel } from "../../types/api.types";
import type { RootState } from "../store";

interface SessionSlice {
  selectedProvider: string;
  availableModels: LLMModel[];
  modelsStatus: "idle" | "loading" | "ready" | "error";
  modelsError: string | null;
  leftbarCollapsed: boolean;
  isUploading: boolean;
  processingTasks: Record<string, "active" | "task_complete" | "resuming">;
  activePanel: PanelType | null;
}

const initialState: SessionSlice = {
  selectedProvider: "",
  availableModels: [],
  modelsStatus: "idle",
  modelsError: null,
  leftbarCollapsed: false,
  isUploading: false,
  processingTasks: {},
  activePanel: null,
};

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {
    setSelectedProvider: (state, action: PayloadAction<string>) => {
      state.selectedProvider = action.payload;
    },
    setAvailableModels: (state, action: PayloadAction<LLMModel[]>) => {
      state.availableModels = action.payload;
    },
    setModelsStatus: (state, action: PayloadAction<SessionSlice["modelsStatus"]>) => {
      state.modelsStatus = action.payload;
    },
    setModelsError: (state, action: PayloadAction<string | null>) => {
      state.modelsError = action.payload;
    },
    setLeftbarCollapsed: (state, action: PayloadAction<boolean>) => {
      state.leftbarCollapsed = action.payload;
    },
    toggleLeftbarCollapsed: (state) => {
      state.leftbarCollapsed = !state.leftbarCollapsed;
    },
    startProcessing: (state, action: PayloadAction<string>) => {
      state.processingTasks[action.payload] = "active";
    },
    completeProcessing: (state, action: PayloadAction<string>) => {
      if (state.processingTasks[action.payload]) {
        state.processingTasks[action.payload] = "task_complete";
      }
    },
    startResuming: (state, action: PayloadAction<string>) => {
      if (state.processingTasks[action.payload]) {
        state.processingTasks[action.payload] = "resuming";
      }
    },
    finishProcessing: (state, action: PayloadAction<string>) => {
      delete state.processingTasks[action.payload];
    },
    setIsUploading: (state, action: PayloadAction<boolean>) => {
      state.isUploading = action.payload;
    },
    setActivePanel: (state, action: PayloadAction<PanelType | null>) => {
      state.activePanel = state.activePanel === action.payload ? null : action.payload
    },
  },
});

export const {
  setSelectedProvider,
  setAvailableModels,
  setModelsStatus,
  setModelsError,
  setLeftbarCollapsed,
  toggleLeftbarCollapsed,
  startProcessing,
  completeProcessing,
  startResuming,
  finishProcessing,
  setIsUploading,
  setActivePanel
} = sessionSlice.actions;

// --- Selectors ---
export const selectSessionSlice = (state: RootState) => state.session;

export const selectSelectedProvider = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.selectedProvider
);

export const selectLeftbarCollapsed = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.leftbarCollapsed
);

export const selectAvailableModels = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.availableModels
);

export const selectModelsStatus = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.modelsStatus
);

export const selectModelsError = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.modelsError
);

export const selectProcessingTasks = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.processingTasks
);

export const selectIsUploading = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.isUploading
);

export const selectActivePanel = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.activePanel
);

export default sessionSlice.reducer;
