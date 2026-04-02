export const LayerType = {
  RASTER: "raster",
  VECTOR: "vector",
  THEMATIC: "thematic",
} as const;

export type LayerType = (typeof LayerType)[keyof typeof LayerType];
