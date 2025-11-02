import {
  createSelector,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { PanelType } from "../../types/PanelType";
import { LLM_MODELS } from "../../utils/data";
import type { RootState } from "../store";

interface SessionSlice {
  selectedModel: string;
  leftbarCollapsed: boolean;
  isUploading: boolean;
  processingTasks: Record<string, boolean>;
  activePanel: PanelType | null;
}

const initialState: SessionSlice = {
  selectedModel: LLM_MODELS[0].value,
  leftbarCollapsed: false,
  isUploading: false,
  processingTasks: {},
  activePanel: null,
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
    setIsUploading: (state, action: PayloadAction<boolean>) => {
      state.isUploading = action.payload;
    },
    setActivePanel: (state, action: PayloadAction<PanelType | null>) => {
      state.activePanel = state.activePanel === action.payload ? null : action.payload
    },
  },
});

export const {
  setSelectedModel,
  setLeftbarCollapsed,
  toggleLeftbarCollapsed,
  startProcessing,
  finishProcessing,
  setIsUploading,
  setActivePanel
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

export const selectIsUploading = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.isUploading
);

export const selectActivePanel = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.activePanel
);

export default sessionSlice.reducer;
