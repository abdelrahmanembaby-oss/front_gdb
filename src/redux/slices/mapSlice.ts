import {
  createSelector,
  createSlice,
  createAsyncThunk,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { MapLayer } from "../../types/map.types";
import type { RootState } from "../store";
import { LayerType } from "../../constants/layerTypes";
import type { SessionFile } from "../../types/session.types";
import { addToast } from "@heroui/react";
import { queryKeys } from "../../utils/queryKeys";

export const handleThematicUpdateTask = createAsyncThunk(
  "map/handleThematicUpdateTask",
  async (payload: { task: any; queryClient: any }, { dispatch, getState }) => {
    const { task, queryClient } = payload;
    const { status, name, result, session_id } = task;

    if (name !== "update_thematic_style") return;

    const mapId = task.details?.args?.map_id || result?.payload?.map_id;
    if (!mapId) return;

    if (status === "SUCCESS") {
      addToast({
        title: "Map style updated",
        description: "The thematic layer has been refreshed with your changes.",
        color: "success",
      });

      // Invalidate queries to fetch the fresh config
      queryClient.invalidateQueries({ queryKey: queryKeys.thematicMaps(session_id) });

      // If we have result maps, update Redux immediately too
      const updatedMap = result?.payload?.map_config; // Ensure backend returns this if possible, or we rely on query invalidation
      if (updatedMap) {
        dispatch(updateThematicLayerConfig({ mapId, mapConfig: updatedMap }));
      }
    } else if (status === "FAILURE") {
      addToast({
        title: "Update failed",
        description: result?.message || "Failed to update the map style.",
        color: "danger",
      });
    }

    // Always clear loading state on terminal status
    if (["SUCCESS", "FAILURE", "CANCELLED"].includes(status)) {
      dispatch(clearThematicLoading(mapId));
    }
  }
);


interface LayerProgress {
  [assetId: string]: {
    isProcessing: boolean;
    progress: number | null;
    message: string;
    taskId?: number;
  };
}

interface VectorLayerMetadata {
  id: string;
  geometry: string;
  [key: string]: any;
}

export interface LayerStyle {
  fillColor?: string;
  fillOpacity?: number;
  showFill?: boolean;
  markerColor?: string;
  markerOpacity?: number;
  showMarkers?: boolean;
  strokeColor?: string;
  strokeWidth?: number;
  showStroke?: boolean;
  circleRadius?: number;
}

interface ZoomRequest {
  id: string;
  layerType: LayerType;
  assetId?: string;
  name?: string;
  bounds?: any;
}

interface MapSlice {
  selectedLayers: MapLayer[];
  isExpanded: boolean;
  isTableExpanded: boolean;
  activeTableAssetId: string | null;
  layerProgress: LayerProgress;
  thematicLoading: {
    [mapId: string]: {
      isLoading: boolean;
    };
  };
  tileServicesWarmed: { vector: boolean; raster: boolean };
  vectorSourceLoading: Record<string, boolean>;
  rasterSourceLoading: boolean;
  mapTileLoading: boolean;
  vectorLayersMetadata: {
    [assetId: string]: VectorLayerMetadata[];
  };
  selectedFeatureFidsByAsset: Record<string, string[]>;
  layerStyles: {
    [assetId: string]: LayerStyle;
  };
  zoomRequest: ZoomRequest | null;
  lastManualZoomAt: number;
  hasInitialLocationZoom: boolean;
  viewState: {
    longitude: number;
    latitude: number;
    zoom: number;
    pitch: number;
    bearing: number;
  } | null;
  currentBasemapId: string;
  isIsolated: boolean;
  jumpToFeature: { assetId: string; fid: string } | null;
  flashFeature: { assetId: string; fid: string; nonce: number } | null;
  columnVisibility: Record<string, string[]>;
  selectionMode: "normal" | "attribute_locked";
}

const initialState: MapSlice = {
  selectedLayers: [],
  isExpanded: false,
  isTableExpanded: false,
  activeTableAssetId: null,
  layerProgress: {},
  thematicLoading: {},
  tileServicesWarmed: { vector: false, raster: false },
  vectorSourceLoading: {},
  rasterSourceLoading: false,
  mapTileLoading: false,
  vectorLayersMetadata: {},
  selectedFeatureFidsByAsset: {},
  layerStyles: {},
  zoomRequest: null,
  lastManualZoomAt: 0,
  hasInitialLocationZoom: false,
  viewState: null,
  currentBasemapId: "streets",
  isIsolated: false,
  jumpToFeature: null,
  flashFeature: null,
  columnVisibility: {},
  selectionMode: "normal",
};

const clearColumnVisibilityForAsset = (state: MapSlice, assetId: string | null | undefined) => {
  if (!assetId) return;
  const assetPrefix = `${assetId}:`;
  state.columnVisibility = Object.fromEntries(
    Object.entries(state.columnVisibility).filter(([key]) => !key.startsWith(assetPrefix))
  );
};

const mapSlice = createSlice({
  name: "map",
  initialState,
  reducers: {
    setSelectedLayers: (state, action: PayloadAction<MapLayer[]>) => {
      state.selectedLayers = action.payload;
      if (action.payload.length > 0) {
        state.hasInitialLocationZoom = true;
      }
    },
    setIsIsolated: (state, action: PayloadAction<boolean>) => {
      state.isIsolated = action.payload;
    },
    addLayer: (state, action: PayloadAction<MapLayer>) => {
      const { name, assetId, layerType, mapConfig } = action.payload;

      // Explicit layer addition should suppress the one-time "welcome" location zoom
      state.hasInitialLocationZoom = true;

      if (layerType === LayerType.THEMATIC && mapConfig?.id) {
        // For thematic layers, check by mapConfig.id
        if (!state.selectedLayers.some(
          (layer) => layer.layerType === LayerType.THEMATIC && layer.mapConfig?.id === mapConfig.id
        )) {
          state.selectedLayers.push(action.payload);
        }
      } else {
        // For other layers, check by assetId (preferred) or name and layerType
        if (!state.selectedLayers.some(
          (f) => (assetId ? f.assetId === assetId : f.name === name) && f.layerType === layerType
        )) {
          state.selectedLayers.push(action.payload);
        }
      }
    },

    removeLayer: (state, action: PayloadAction<MapLayer>) => {
      const { name, assetId, layerType, mapConfig } = action.payload;

      if (layerType === LayerType.THEMATIC && mapConfig?.id) {
        state.selectedLayers = state.selectedLayers.filter(
          (layer) => !(layer.layerType === LayerType.THEMATIC && layer.mapConfig?.id === mapConfig.id)
        );
      } else {
        state.selectedLayers = state.selectedLayers.filter(
          (layer) => !((assetId ? layer.assetId === assetId : layer.name === name) && layer.layerType === layerType)
        );
      }
    },
    updateThematicLayerConfig: (
      state,
      action: PayloadAction<{
        mapId: string;
        mapConfig: MapLayer["mapConfig"];
      }>
    ) => {
      const { mapId, mapConfig } = action.payload;
      state.selectedLayers = state.selectedLayers.map((layer) =>
        layer.layerType === LayerType.THEMATIC && layer.mapConfig?.id === mapId
          ? { ...layer, mapConfig }
          : layer
      );
    },
    setIsExpanded: (state, action: PayloadAction<boolean>) => {
      state.isExpanded = action.payload;
      // Close table if map is maximizing and there isn't enough space
    },

    toggleExpanded: (state) => {
      state.isExpanded = !state.isExpanded;
    },

    openTable: (state, action: PayloadAction<SessionFile>) => {
      state.isTableExpanded = true;
      state.activeTableAssetId = action.payload.asset_id;
    },
    closeTableForAsset: (state, action: PayloadAction<string>) => {
      if (state.activeTableAssetId !== action.payload) return;
      state.isTableExpanded = false;
      state.activeTableAssetId = null;
      state.isIsolated = false;
      delete state.selectedFeatureFidsByAsset[action.payload];
      clearColumnVisibilityForAsset(state, action.payload);
    },

    closeTable: (state) => {
      const closingAssetId = state.activeTableAssetId;
      state.isTableExpanded = false;
      state.activeTableAssetId = null;
      state.isIsolated = false;
      clearColumnVisibilityForAsset(state, closingAssetId);
    },

    toggleTable: (state) => {
      state.isTableExpanded = !state.isTableExpanded;
      if (!state.isTableExpanded) {
        const closingAssetId = state.activeTableAssetId;
        state.activeTableAssetId = null;
        state.isIsolated = false;
        clearColumnVisibilityForAsset(state, closingAssetId);
      }
    },

    clearLayers: (state) => {
      state.selectedLayers = [];
      state.isExpanded = false;
      state.isTableExpanded = false;
      state.activeTableAssetId = null;
      state.isIsolated = false;
      state.selectedFeatureFidsByAsset = {};
      state.layerProgress = {};
      state.vectorLayersMetadata = {};
      state.layerStyles = {};
      state.tileServicesWarmed = { vector: false, raster: false };
      state.vectorSourceLoading = {};
      state.rasterSourceLoading = false;
      state.mapTileLoading = false;
      state.columnVisibility = {};
      state.hasInitialLocationZoom = false;
      state.viewState = null;
      state.zoomRequest = null;
      state.selectionMode = "normal";
    },
    setLayerProgress: (state, action: PayloadAction<LayerProgress>) => {
      state.layerProgress = action.payload;
    },
    updateLayerProgress: (
      state,
      action: PayloadAction<{
        assetId: string;
        progress: {
          isProcessing: boolean;
          progress: number | null;
          message: string;
          taskId?: number;
        };
      }>
    ) => {
      state.layerProgress[action.payload.assetId] = action.payload.progress;
    },
    removeLayerProgress: (state, action: PayloadAction<string>) => {
      delete state.layerProgress[action.payload];
    },
    setThematicLoading: (
      state,
      action: PayloadAction<{
        mapId: string;
        isLoading: boolean;
      }>
    ) => {
      const { mapId, isLoading } = action.payload;
      state.thematicLoading[mapId] = { isLoading };
    },
    clearThematicLoading: (state, action: PayloadAction<string>) => {
      delete state.thematicLoading[action.payload];
    },
    setVectorSourceLoading: (
      state,
      action: PayloadAction<{ assetId: string; isLoading: boolean }>
    ) => {
      const { assetId, isLoading } = action.payload;
      if (isLoading) {
        state.vectorSourceLoading[assetId] = true;
      } else {
        delete state.vectorSourceLoading[assetId];
      }
    },
    setRasterSourceLoading: (state, action: PayloadAction<boolean>) => {
      state.rasterSourceLoading = action.payload;
    },
    setVectorLayerMetadata: (
      state,
      action: PayloadAction<{
        assetId: string;
        metadata: VectorLayerMetadata[];
      }>
    ) => {
      state.vectorLayersMetadata[action.payload.assetId] =
        action.payload.metadata;
    },
    updateLayerStyle: (
      state,
      action: PayloadAction<{
        assetId: string;
        style: Partial<LayerStyle>;
      }>
    ) => {
      const { assetId, style } = action.payload;
      state.layerStyles[assetId] = {
        ...(state.layerStyles[assetId] || {}),
        ...style,
      };
    },
    clearVectorLayerMetadata: (state) => {
      state.vectorLayersMetadata = {};
    },
    setSelectedFeatureFidsForAsset: (
      state,
      action: PayloadAction<{ assetId: string; fids: string[] }>
    ) => {
      const { assetId, fids } = action.payload;
      if (!assetId) return;
      state.selectedFeatureFidsByAsset[assetId] = fids;
    },
    clearSelectedFeatureFids: (
      state,
      action: PayloadAction<{ assetId?: string } | undefined>
    ) => {
      const assetId = action.payload?.assetId;
      if (assetId) {
        delete state.selectedFeatureFidsByAsset[assetId];
      } else {
        state.selectedFeatureFidsByAsset = {};
      }
    },
    requestZoomToLayer: (state, action: PayloadAction<ZoomRequest>) => {
      state.zoomRequest = action.payload;
      state.lastManualZoomAt = Date.now();
      state.hasInitialLocationZoom = true;
    },
    setHasInitialLocationZoom: (state, action: PayloadAction<boolean>) => {
      state.hasInitialLocationZoom = action.payload;
    },
    setViewState: (state, action: PayloadAction<MapSlice["viewState"]>) => {
      state.viewState = action.payload;
    },
    setCurrentBasemapId: (state, action: PayloadAction<string>) => {
      state.currentBasemapId = action.payload;
    },
    setSelectionMode: (
      state,
      action: PayloadAction<"normal" | "attribute_locked">
    ) => {
      state.selectionMode = action.payload;
    },
    clearZoomRequest: (state, action: PayloadAction<string | undefined>) => {
      if (!action.payload || state.zoomRequest?.id === action.payload) {
        state.zoomRequest = null;
      }
    },
    setTileServiceWarmed: (state, action: PayloadAction<"vector" | "raster">) => {
      state.tileServicesWarmed[action.payload] = true;
    },
    setMapTileLoading: (state, action: PayloadAction<boolean>) => {
      state.mapTileLoading = action.payload;
    },
    setJumpToFeature: (state, action: PayloadAction<{ assetId: string; fid: string } | null>) => {
      state.jumpToFeature = action.payload;
    },
    setColumnVisibility: (
      state,
      action: PayloadAction<{
        assetId: string;
        visibilityKey: string;
        visibleColumns: string[];
      }>
    ) => {
      const { assetId, visibilityKey, visibleColumns } = action.payload;
      const assetPrefix = `${assetId}:`;
      const nextEntries = Object.entries(state.columnVisibility).filter(
        ([key]) => !key.startsWith(assetPrefix) || key === visibilityKey
      );
      state.columnVisibility = {
        ...Object.fromEntries(nextEntries),
        [visibilityKey]: visibleColumns,
      };
    },
    resetColumnVisibility: (state, action: PayloadAction<{ assetId: string }>) => {
      const assetPrefix = `${action.payload.assetId}:`;
      state.columnVisibility = Object.fromEntries(
        Object.entries(state.columnVisibility).filter(
          ([key]) => !key.startsWith(assetPrefix)
        )
      );
    },
    setFlashFeature: (
      state,
      action: PayloadAction<{ assetId: string; fid: string; nonce?: number } | null>
    ) => {
      if (!action.payload) {
        state.flashFeature = null;
        return;
      }
      state.flashFeature = {
        assetId: action.payload.assetId,
        fid: action.payload.fid,
        nonce: action.payload.nonce ?? Date.now(),
      };
    },
  },
});

const selectThematicLoadingState = (state: RootState) =>
  state.map.thematicLoading || {};

export const selectThematicIsLoading = (mapId: string) =>
  createSelector([selectThematicLoadingState], (thematicLoading) => {
    const state = thematicLoading?.[mapId];
    return !!state?.isLoading;
  });

export const selectActiveThematicLoadCount = createSelector(
  [selectThematicLoadingState],
  (thematicLoading) =>
    Object.values(thematicLoading).filter((v: any) => v?.isLoading).length
);

const selectVectorSourceLoadingState = (state: RootState) =>
  state.map.vectorSourceLoading || {};

export const selectActiveVectorSourceLoadCount = createSelector(
  [selectVectorSourceLoadingState],
  (vectorSourceLoading) => Object.values(vectorSourceLoading).filter(Boolean).length
);

export const selectRasterSourceLoading = (state: RootState) =>
  state.map.rasterSourceLoading;

export const {
  setSelectedLayers,
  addLayer,
  removeLayer,
  updateThematicLayerConfig,
  setIsExpanded,
  toggleExpanded,
  openTable,
  closeTableForAsset,
  closeTable,
  toggleTable,
  clearLayers,
  setIsIsolated,
  setLayerProgress,
  updateLayerProgress,
  removeLayerProgress,
  setThematicLoading,
  clearThematicLoading,
  setVectorSourceLoading,
  setRasterSourceLoading,
  setVectorLayerMetadata,
  updateLayerStyle,
  clearVectorLayerMetadata,
  setSelectedFeatureFidsForAsset,
  clearSelectedFeatureFids,
  requestZoomToLayer,
  setHasInitialLocationZoom,
  setViewState,
  setCurrentBasemapId,
  setSelectionMode,
  clearZoomRequest,
  setTileServiceWarmed,
  setMapTileLoading,
  setJumpToFeature,
  setFlashFeature,
  setColumnVisibility,
  resetColumnVisibility,
} = mapSlice.actions;

// Selectors
export const selectMapSlice = (state: RootState) => state.map;

export const selectCurrentBasemapId = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.currentBasemapId
);

export const selectSelectedLayers = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.selectedLayers
);

export const selectIsExpanded = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.isExpanded
);

export const selectIsIsolated = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.isIsolated
);

export const selectIsTableExpanded = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.isTableExpanded
);

export const selectActiveTableAssetId = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.activeTableAssetId
);

export const selectThematicLayers = createSelector(
  [selectSelectedLayers],
  (layers) => layers.filter((l) => l.layerType === LayerType.THEMATIC)
);

export const selectRasterLayers = createSelector(
  [selectSelectedLayers],
  (layers) => layers.filter((l) => l.layerType === LayerType.RASTER)
);

export const selectVectorLayers = createSelector(
  [selectSelectedLayers],
  (layers) => layers.filter((l) => l.layerType === LayerType.VECTOR)
);

export const selectLayerProgress = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.layerProgress
);

export const selectVectorLayersMetadata = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.vectorLayersMetadata
);

export const selectLayerStyles = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.layerStyles
);

export const selectSelectedFeatureFidsByAsset = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.selectedFeatureFidsByAsset
);

export const selectZoomRequest = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.zoomRequest
);

export const selectTileServicesWarmed = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.tileServicesWarmed
);

export const selectMapTileLoading = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.mapTileLoading
);

export const selectLastManualZoomAt = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.lastManualZoomAt
);

export const selectHasInitialLocationZoom = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.hasInitialLocationZoom
);

export const selectViewState = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.viewState
);

export const selectJumpToFeature = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.jumpToFeature
);

export const selectFlashFeature = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.flashFeature
);

export const selectColumnVisibility = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.columnVisibility
);

export const selectSelectionMode = createSelector(
  [selectMapSlice],
  (mapSlice) => mapSlice.selectionMode
);

export type { LayerProgress, VectorLayerMetadata, ZoomRequest };

export default mapSlice.reducer;
