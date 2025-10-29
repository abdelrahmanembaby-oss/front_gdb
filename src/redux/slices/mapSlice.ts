import {
  createSelector,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { MapLayer } from "../../types/map.types";
import type { RootState } from "../store";

interface TargetLayerForFit {
  name: string;
  layerType?: "vector" | "raster" | "thematic";
}

interface MapSlice {
  selectedLayers: MapLayer[];
  isExpanded: boolean;
  targetLayerForFit: TargetLayerForFit | null;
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
    setSelectedLayers: (state, action: PayloadAction<MapLayer[]>) => {
      state.selectedLayers = action.payload;
    },
    addLayer: (state, action: PayloadAction<MapLayer>) => {
      const { name, layerType } = action.payload;
      if (!state.selectedLayers.some(
        (f) => f.name === name && f.layerType === layerType
      )) {
        state.selectedLayers.push(action.payload);
      }
    },

    removeLayer: (state, action: PayloadAction<MapLayer>) => {
      const { name, layerType } = action.payload;
      state.selectedLayers = state.selectedLayers.filter(
        (layer) => !(layer.name === name && layer.layerType === layerType)
      );
    },
    setIsExpanded: (state, action: PayloadAction<boolean>) => {
      state.isExpanded = action.payload;
    },

    toggleExpanded: (state) => {
      state.isExpanded = !state.isExpanded;
    },

    // ✅ Fixed: accept { name, layerType } or null
    setTargetLayerForFit: (
      state,
      action: PayloadAction<TargetLayerForFit | null>
    ) => {
      state.targetLayerForFit = action.payload;
    },

    clearLayers: (state) => {
      state.selectedLayers = [];
      state.targetLayerForFit = null;
      state.isExpanded = false;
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
  clearLayers,
} = mapSlice.actions;

// Selectors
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

// Optional selectors for specific types
export const selectThematicLayers = createSelector(
  [selectSelectedLayers],
  (layers) => layers.filter((l) => l.layerType === "thematic")
);

export const selectRasterLayers = createSelector(
  [selectSelectedLayers],
  (layers) => layers.filter((l) => l.layerType === "raster")
);

export const selectVectorLayers = createSelector(
  [selectSelectedLayers],
  (layers) => layers.filter((l) => l.layerType === "vector")
);

export default mapSlice.reducer;
