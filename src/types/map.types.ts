/**
 * Map-related types
 */

import type { LayerType } from "../constants/layerTypes";

export interface MapConfig {
  id: string;
  name: string;
  asset_id: string;
  tile_url?: string;
  tile_source_layer?: string;
  bounds?: [number, number, number, number];
  pmtiles_url?: string | null;
  pmtiles_asset?: string;
  column: string;
  legend: any;
  map_type?: string;
  classification_method?: string;
  num_bins?: number;
  color_scheme?: string;
  normalize_mode?: string;
  normalize_by?: string | null;
  data_url?: string;
  opacity?: number;
  bounds: [[number, number], [number, number]];
  maplibre: {
    sources: {
      [key: string]: {
        type: "vector";
        url?: string | null;
        attribution?: string;
      };
    };
    layers: {
      id: string;
      type: "fill" | "line" | "circle" | string;
      source: string;
      "source-layer": string;
      paint: Record<string, any>;
    }[];
  };
}

export interface MapLayer {
  name: string;
  assetId?: string;
  layerType?: LayerType;
  mapConfig?: MapConfig; // Only for thematic maps
}

export type BasemapOption = {
  id: string;
  name: string;
  styleUrl: string;
};

export interface RasterValueRow {
  name: string;
  bands: { name: string; value: number }[];
  hit: boolean;
}

export interface PopupInfo {
  lng: number;
  lat: number;
  vector?: {
    properties: Record<string, any>;
    layer?: string;
    assetId?: string;
    fid?: string | number;
    thematicValueField?: string;
  }[];
  rasterValues?: RasterValueRow[];
  rasterValuesLoading?: boolean;
}
