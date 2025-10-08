import {
  createSelector,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { UploadedFile } from "../../types/UploadedFile";
import type { RootState } from "../store";

interface MapSlice {
  selectedLayers: UploadedFile[];
  isExpanded: boolean;
  targetLayerForFit: string | null;
}

const initialState: MapSlice = {
  selectedLayers: [],
  isExpanded: false,
  targetLayerForFit: null,
};

const mapSlice = createSlice({
  name: "map",
  initialState,
  reducers: {
    setSelectedLayers: (state, action: PayloadAction<UploadedFile[]>) => {
      state.selectedLayers = action.payload;
    },
    addLayer: (state, action: PayloadAction<UploadedFile>) => {
      if (!state.selectedLayers.some((f) => f.name === action.payload.name)) {
        state.selectedLayers.push(action.payload);
      }
    },
    removeLayer: (state, action: PayloadAction<UploadedFile>) => {
      state.selectedLayers = state.selectedLayers.filter(
        (layer) => layer.name !== action.payload.name
      );
    },
    setIsExpanded: (state, action: PayloadAction<boolean>) => {
      state.isExpanded = action.payload;
    },
    toggleExpanded: (state) => {
      state.isExpanded = !state.isExpanded;
    },
    setTargetLayerForFit: (state, action: PayloadAction<string | null>) => {
      state.targetLayerForFit = action.payload;
    },
  },
});

export const {
  setSelectedLayers,
  addLayer,
  removeLayer,
  setIsExpanded,
  toggleExpanded,
  setTargetLayerForFit,
} = mapSlice.actions;

export const selectMapSlice = (state: RootState) => state.map;

export const selectSelectedLayers = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.selectedLayers
);

export const selectIsExpanded = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.isExpanded
);

export const selectTargetLayerForFit = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.targetLayerForFit
);

export default mapSlice.reducer;
