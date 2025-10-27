import type { LLMModel } from "../types/LLMModel";

export const toolCallArgsToHide = ["session_id", "toolcall_id"];

export const genericStreamErrorMessage =
  "Sorry, I'm having trouble generating a response right now. Please try again in a moment.";

export const SUPPORTED_FORMATS: Record<
  string,
  {
    primaryExt: string;
    required: string[];
    optional?: string[];
    isDirectory?: boolean;
  }
> = {
  Shapefile: {
    primaryExt: ".shp",
    required: [".shx", ".dbf", ".prj"],
    optional: [
      ".sbn",
      ".sbx",
      ".fbn",
      ".fbx",
      ".ain",
      ".aih",
      ".atx",
      ".ixs",
      ".mxs",
      ".xml",
      ".cpg",
    ],
  },
  GeoJSON: {
    primaryExt: ".geojson",
    required: [],
    optional: [],
  },
  KML: { primaryExt: ".kml", required: [], optional: [] },
  GPKG: { primaryExt: ".gpkg", required: [], optional: [] },
  "Raster (GeoTIFF)": { primaryExt: ".tif", required: [], optional: [".tfw"] },
  NetCDF: { primaryExt: ".nc", required: [] },
  ZARR: { primaryExt: ".zarr", required: [] },
  Parquet: { primaryExt: ".parquet", required: [] },
  CSV: { primaryExt: ".csv", required: [] },
  XYZ: { primaryExt: ".xyz", required: [], isDirectory: true },
};

export const mapColorPalette = [
  "#1f77b4",
  "#ff7f0e",
  "#2ca02c",
  "#d62728",
  "#9467bd",
  "#8c564b",
  "#e377c2",
  "#7f7f7f",
  "#bcbd22",
  "#17becf",
  "#393b79",
  "#637939",
  "#8c6d31",
  "#843c39",
  "#7b4173",
  "#3182bd",
  "#e6550d",
  "#31a354",
  "#756bb1",
  "#636363",
];

export const LLM_MODELS: LLMModel[] = [
  {
    value: "openai:gpt-4.1",
    display: "GPT 4.1",
    provider: "openai",
    disabled: false,
  },
  {
    value: "google_genai:gemini-2.5-pro",
    display: "Gemini 2.5 Pro",
    provider: "google_genai",
    disabled: false,
  },
  {
    value: "ollama:gpt-oss-20b",
    display: "GPT OSS 20B",
    provider: "ollama",
    isLocal: true,
    disabled: true,
  },
];

export const LAYER_Z_INDICES = {
  BASE_TILE: 1,
  MAP_LAYER: 10,
};

export const workflows = ["SLR Depth Analysis"];
export const tools = ["SLR Depth Analysis"];

export const TABLE_FILE_EXTS = [
  ".csv",
  ".geojson",
  ".shp",
  ".gpkg",
  ".kml",
  ".xyz",
  ".parquet",
  ".nc",
  ".zarr",
];

export const MAP_FILE_EXTS = [
  ".geojson",
  ".shp",
  ".gpkg",
  ".kml",
  ".xyz",
  ".nc",
  ".tif",
  ".tiff",
  ".jp2",
  ".img",
  ".zarr",
];
