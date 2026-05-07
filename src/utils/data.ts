import type { BasemapOption } from "@/types/map.types";
import { BsGrid3X3Gap } from "react-icons/bs";
import { TbVectorTriangle } from "react-icons/tb";
import { FaMap } from "react-icons/fa";
import { AiOutlineFile } from "react-icons/ai";
import { FiTable } from "react-icons/fi";
import type { IconType } from "react-icons";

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
  | "TABULAR"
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
  TABULAR: {
    icon: FiTable,
    size: 14,
    className: "text-blue-600",
    title: "Table",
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
    styleUrl: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  },
  {
    id: "dark",
    name: "Dark",
    styleUrl: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  },
  {
    id: "satellite",
    name: "Satellite",
    styleUrl: JSON.stringify({
      version: 8,
      sources: {
        "esri-satellite": {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "© Esri © OpenStreetMap Contributors",
        },
      },
      layers: [
        {
          id: "esri-satellite",
          type: "raster",
          source: "esri-satellite",
          minzoom: 0,
        },
      ],
    }),
  },
];
