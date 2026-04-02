import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type CatalogPendingAction = "assign_crs" | "renaming" | null;

interface CatalogUiSessionState {
  pendingActions: Record<string, CatalogPendingAction>;
}

interface CatalogUiState {
  sessions: Record<string, CatalogUiSessionState>;
}

const initialState: CatalogUiState = {
  sessions: {},
};

const catalogUiSlice = createSlice({
  name: "catalogUi",
  initialState,
  reducers: {
    setPendingCatalogAction: (
      state,
      action: PayloadAction<{ sessionId: string; assetId: string; action: CatalogPendingAction }>
    ) => {
      const { sessionId, assetId, action: actionType } = action.payload;
      if (!state.sessions[sessionId]) {
        state.sessions[sessionId] = { pendingActions: {} };
      }
      state.sessions[sessionId].pendingActions[assetId] = actionType;
    },

    clearCatalogUiSession: (state, action: PayloadAction<string>) => {
      delete state.sessions[action.payload];
    },
  },
});

export const { setPendingCatalogAction, clearCatalogUiSession } = catalogUiSlice.actions;
export default catalogUiSlice.reducer;
