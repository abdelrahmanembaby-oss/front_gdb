import type { BasemapOption } from "@/types/map.types";
import { BsGrid3X3Gap } from "react-icons/bs";
import { TbVectorTriangle } from "react-icons/tb";
import { FaMap, FaFilePdf, FaFileWord, FaFileExcel, FaFilePowerpoint } from "react-icons/fa";
import { AiOutlineFile } from "react-icons/ai";
import type { IconType } from "react-icons";
import { config } from "@/config/config";

export const toolCallArgsToHide = ["session_id", "toolcall_id", "user_id"];

export const TABLE_HIDDEN_COLUMNS = ["geometry_bbox", "bbox", "griidai_fid", "join_field", "_mvt_id"];

export const genericStreamErrorMessage =
  "Sorry, I'm having trouble generating a response right now. Please try again in a moment.";

export const LAYER_Z_INDICES = {
  BASE_TILE: 1,
  MAP_LAYER: 10,
};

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
