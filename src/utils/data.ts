import type { BasemapOption } from "@/types/BasemapOption";
import type { LLMModel } from "../types/LLMModel";
import { BsGrid3X3Gap } from "react-icons/bs";
import { TbVectorTriangle } from "react-icons/tb";
import { FaMap } from "react-icons/fa";
import { AiOutlineFile } from "react-icons/ai";
import type { IconType } from "react-icons";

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
  ZARR: { primaryExt: ".zarr", required: [], isDirectory: true },
  Parquet: { primaryExt: ".parquet", required: [] },
  CSV: { primaryExt: ".csv", required: [] },
  XYZ: { primaryExt: ".xyz", required: [], isDirectory: true },
};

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
export const tools = [];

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
  ".fgb",
];

export const MAP_FILE_EXTS = [
  ".geojson",
  ".shp",
  ".gpkg",
  ".kml",
  ".tif",
  ".tiff",
  ".zarr",
  ".fgb",
];

export const RASTER_FILE_EXTS = [
  ".tif",
  ".tiff",
  ".jp2",
  ".grb",
  ".grb2",
  ".img",
  ".zarr",
];

export const VECTOR_FILE_EXTS = [
  ".geojson",
  ".shp",
  ".gpkg",
  ".kml",
  ".kmz",
  ".gml",
  ".fgb",
];

export type FileType = "RASTER" | "VECTOR" | "THEMATIC" | "DEFAULT";

export interface FileTypeIconConfig {
  icon: IconType;
  size: number;
  className: string;
  title: string;
}

export const FILE_TYPE_ICONS: Record<FileType, FileTypeIconConfig> = {
  RASTER: {
    icon: BsGrid3X3Gap,
    size: 14,
    className: "text-purple-600",
    title: "Raster",
  },
  VECTOR: {
    icon: TbVectorTriangle,
    size: 14,
    className: "text-green-600",
    title: "Vector",
  },
  THEMATIC: {
    icon: FaMap,
    size: 14,
    className: "text-blue-600",
    title: "Thematic Map",
  },
  DEFAULT: {
    icon: AiOutlineFile,
    size: 14,
    className: "text-gray-500",
    title: "File",
  },
};

export const basemaps: BasemapOption[] = [
  {
    id: "light",
    name: "Light",
    styleUrl: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  },
  {
    id: "satellite",
    name: "Esri World Imagery",
    // Esri doesn't provide a MapLibre JSON style, so we define a custom style JSON here:
    styleUrl: JSON.stringify({
      version: 8,
      sources: {
        "esri-world-imagery": {
          type: "raster",
          tiles: [
            "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          attribution:
            "Tiles © Esri — Source: Esri, Earthstar Geographics, Maxar, and the GIS User Community",
        },
      },
      layers: [
        {
          id: "esri-world-imagery",
          type: "raster",
          source: "esri-world-imagery",
          minzoom: 0,
          maxzoom: 22,
        },
      ],
    }),
  },
];
