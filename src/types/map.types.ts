/**
 * Map-related types
 */

export interface MapConfig {
  id: string;
  name: string;
  filename: string;
  dataset: string;
  pmtiles_url?: string | null;
  pmtiles_asset?: string;
  is_permanent: boolean;
  column: string;
  legend: any;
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
  layerType?: "raster" | "vector" | "thematic";
  mapConfig?: MapConfig; // Only for thematic maps
}

export type BasemapOption = {
  id: string;
  name: string;
  styleUrl: string;
};
