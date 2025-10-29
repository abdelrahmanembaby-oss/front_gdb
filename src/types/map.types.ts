export interface MapConfig {
  id: string;
  dataset: string;
  name: string;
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
