export interface MapConfig {
  dataset: string;
  name: string;
  config_filename: string;
  column: string;
  styleConfig: any;
  geojson: any;
  bounds?: [[number, number], [number, number]];
  tooltipFields?: string[];
}

export interface MapLayer {
  name: string;
  layerType?: "raster" | "vector" | "thematic";
  mapConfig?: MapConfig; // Only for thematic maps
}
