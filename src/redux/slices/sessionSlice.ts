import { createSelector, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { LLM_MODELS } from "../../utils/data";
import type { RootState } from "../store";

interface SessionSlice {
  selectedModel: string;
  leftbarCollapsed: boolean;
  processingTasks: Record<string, boolean>; // NEW
}

const initialState: SessionSlice = {
  selectedModel: LLM_MODELS[0].value,
  leftbarCollapsed: false,
  processingTasks: {},
};

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {
    setSelectedModel: (state, action: PayloadAction<string>) => {
      state.selectedModel = action.payload;
    },
    setLeftbarCollapsed: (state, action: PayloadAction<boolean>) => {
      state.leftbarCollapsed = action.payload;
    },
    toggleLeftbarCollapsed: (state) => {
      state.leftbarCollapsed = !state.leftbarCollapsed;
    },
    startProcessing: (state, action: PayloadAction<string>) => {
      state.processingTasks[action.payload] = true;
    },
    finishProcessing: (state, action: PayloadAction<string>) => {
      delete state.processingTasks[action.payload];
    },
  },
});

export const {
  setSelectedModel,
  setLeftbarCollapsed,
  toggleLeftbarCollapsed,
  startProcessing,
  finishProcessing,
} = sessionSlice.actions;

// --- Selectors ---
export const selectSessionSlice = (state: RootState) => state.session;

export const selectSelectedModel = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.selectedModel
);

export const selectLeftbarCollapsed = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.leftbarCollapsed
);

export const selectProcessingTasks = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.processingTasks
);

export default sessionSlice.reducer;
