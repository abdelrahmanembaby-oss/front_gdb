import type { BasemapOption } from "@/types/map.types";
import { BsGrid3X3Gap } from "react-icons/bs";
import { TbVectorTriangle } from "react-icons/tb";
import { FaMap, FaFilePdf, FaFileWord, FaFileExcel, FaFilePowerpoint } from "react-icons/fa";
import { AiOutlineFile } from "react-icons/ai";
import type { IconType } from "react-icons";
import { config } from "@/config/config";

export const toolCallArgsToHide = ["session_id", "toolcall_id"];

export const genericStreamErrorMessage =
  "Sorry, I'm having trouble generating a response right now. Please try again in a moment.";

export const SUPPORTED_FORMATS: Record<
  string,
  {
    label: string;
    primaryExt: string;
    required: string[];
    optional?: string[];
    alternatePrimaryExts?: string[];
    isDirectory?: boolean;
    active: boolean;
  }
> = {
  vector_shapefile: {
    label: "Shapefile",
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
  vector_gpkg: { label: "GPKG", primaryExt: ".gpkg", required: [], optional: [], active: true },
  container_gdb: {
    label: "FileGDB",
    primaryExt: ".gdb",
    required: [],
    optional: [],
    alternatePrimaryExts: [".zip"],
    isDirectory: true,
    active: true,
  },
  tabular_csv: { label: "CSV", primaryExt: ".csv", required: [], alternatePrimaryExts: [".tsv"], active: true },
  generic_document_pdf: { label: "PDF", primaryExt: ".pdf", required: [], active: true },
  generic_document_word: { label: "Word", primaryExt: ".docx", required: [], alternatePrimaryExts: [".doc"], active: true },
  tabular_excel: { label: "Excel", primaryExt: ".xlsx", required: [], alternatePrimaryExts: [".xls"], active: true },
  generic_document_ppt: { label: "PowerPoint", primaryExt: ".pptx", required: [], alternatePrimaryExts: [".ppt"], active: true },
  raster_geotiff: {
    label: "Raster (GeoTIFF)",
    primaryExt: ".tif",
    required: [],
    optional: [".tfw"],
    alternatePrimaryExts: [".tiff"],
    active: true,
  },
  vector_geojson: {
    label: "GeoJSON",
    primaryExt: ".geojson",
    required: [],
    optional: [],
    active: true,
  },
  vector_kml: { label: "KML", primaryExt: ".kml", required: [], optional: [], active: false },
  raster_netcdf: { label: "NetCDF", primaryExt: ".nc", required: [], active: false },
  raster_zarr: { label: "ZARR", primaryExt: ".zarr", required: [], isDirectory: true, active: false },
  tabular_parquet: { label: "Parquet", primaryExt: ".parquet", required: [], active: true },
};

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
  ".gdb",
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
  ".gdb",
  ".kml",
  ".kmz",
  ".gml",
  ".fgb",
];

export const PDF_FILE_EXTS = [".pdf"];
export const WORD_FILE_EXTS = [".doc", ".docx"];
export const EXCEL_FILE_EXTS = [".xls", ".xlsx"];
export const POWERPOINT_FILE_EXTS = [".ppt", ".pptx"];

export type FileType =
  | "RASTER"
  | "VECTOR"
  | "THEMATIC"
  | "PDF"
  | "WORD"
  | "EXCEL"
  | "POWERPOINT"
  | "DEFAULT";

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
  PDF: {
    icon: FaFilePdf,
    size: 14,
    className: "text-red-600",
    title: "PDF",
  },
  WORD: {
    icon: FaFileWord,
    size: 14,
    className: "text-blue-600",
    title: "Word",
  },
  EXCEL: {
    icon: FaFileExcel,
    size: 14,
    className: "text-green-600",
    title: "Excel",
  },
  POWERPOINT: {
    icon: FaFilePowerpoint,
    size: 14,
    className: "text-orange-600",
    title: "PowerPoint",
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
    id: "streets",
    name: "Streets",
    styleUrl: "mapbox://styles/mapbox/streets-v12",
  },
  {
    id: "mapbox_satellite",
    name: "Satellite",
    styleUrl: JSON.stringify({
      version: 8,
      sources: {
        "mapbox-satellite": {
          type: "raster",
          tiles: [
            `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/{z}/{x}/{y}?access_token=${config.mapboxApiKey}`,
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
];
