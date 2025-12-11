import type { BasemapOption } from "@/types/map.types";
import type { LLMModel } from "../types/api.types";
import { BsGrid3X3Gap } from "react-icons/bs";
import { TbVectorTriangle } from "react-icons/tb";
import { FaMap } from "react-icons/fa";
import { AiOutlineFile } from "react-icons/ai";
import type { IconType } from "react-icons";
import { config } from "@/config/config";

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
    active: boolean;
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
    active: true,
  },
  GPKG: { primaryExt: ".gpkg", required: [], optional: [], active: true },
  CSV: { primaryExt: ".csv", required: [], active: true },
  "Raster (GeoTIFF)": { primaryExt: ".tif", required: [], optional: [".tfw"], active: true },
  GeoJSON: {
    primaryExt: ".geojson",
    required: [],
    optional: [],
    active: true,
  },
  KML: { primaryExt: ".kml", required: [], optional: [], active: false },
  NetCDF: { primaryExt: ".nc", required: [], active: false },
  ZARR: { primaryExt: ".zarr", required: [], isDirectory: true, active: false },
  Parquet: { primaryExt: ".parquet", required: [], active: false },
  XYZ: { primaryExt: ".xyz", required: [], isDirectory: true, active: false },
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
    disabled: true,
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

  // EOXS2 Cloudless (your existing satellite default)
  {
    id: "eox_satellite",
    name: "EOX Satellite",
    styleUrl: JSON.stringify({
      version: 8,
      sources: {
        "eox-s2-cloudless": {
          type: "raster",
          tiles: [
            "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg"
          ],
          tileSize: 256,
          attribution:
            "Sentinel-2 cloudless — https://s2maps.eu/ (EOX)",
        },
      },
      layers: [
        {
          id: "eox-s2-cloudless",
          type: "raster",
          source: "eox-s2-cloudless",
          minzoom: 0,
          maxzoom: 16,
        },
      ],
    }),
  },

  // Mapbox Satellite
  {
    id: "mapbox_satellite",
    name: "Mapbox Satellite",
    styleUrl: JSON.stringify({
      version: 8,
      sources: {
        "mapbox-satellite": {
          type: "raster",
          tiles: [
            `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/{z}/{x}/{y}?access_token=${config.mapboxApiKey}`
          ],
          tileSize: 256,
          attribution: "© Mapbox © OpenStreetMap",
        },
      },
      layers: [
        {
          id: "mapbox-satellite",
          type: "raster",
          source: "mapbox-satellite",
          minzoom: 0,
          maxzoom: 19,
        },
      ],
    }),
  },

  // MapTiler Satellite
  {
    id: "maptiler_satellite",
    name: "MapTiler Satellite",
    styleUrl: JSON.stringify({
      version: 8,
      sources: {
        "maptiler-satellite": {
          type: "raster",
          tiles: [
            `https://api.maptiler.com/maps/satellite/{z}/{x}/{y}.jpg?key=${config.mapTilerApiKey}`
          ],
          tileSize: 256,
          attribution: "© MapTiler © OpenStreetMap contributors",
        },
      },
      layers: [
        {
          id: "maptiler-satellite",
          type: "raster",
          source: "maptiler-satellite",
          minzoom: 0,
          maxzoom: 20,
        },
      ],
    }),
  },
];
