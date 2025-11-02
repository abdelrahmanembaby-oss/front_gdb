export interface MapConfig {
  id: string;
  name: string;
  dataset: string;
  pmtiles_url: string;
  column: string;
  legend: any;
  bounds: [[number, number], [number, number]];
  maplibre: {
    sources: {
      [key: string]: {
        type: "vector";
        url: string;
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
