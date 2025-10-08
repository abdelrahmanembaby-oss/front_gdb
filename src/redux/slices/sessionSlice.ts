import {
  createSelector,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import { LLM_MODELS } from "../../utils/data";
import type { RootState } from "../store";

interface SessionSlice {
  selectedModel: string;
}

const initialState: SessionSlice = {
  selectedModel: LLM_MODELS[0].value,
};

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {
    setSelectedModel: (state, action: PayloadAction<string>) => {
      state.selectedModel = action.payload;
    },
  },
});

export const { setSelectedModel } = sessionSlice.actions;

// --- Selectors ---
export const selectSessionSlice = (state: RootState) => state.session;

export const selectSelectedModel = createSelector(
  [selectSessionSlice],
  (sessionSlice) => sessionSlice.selectedModel
);

export default sessionSlice.reducer;
