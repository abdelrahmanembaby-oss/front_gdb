import type { SessionFile } from "../types/session.types";
import {
    FILE_TYPE_ICONS,
} from "./data";
import type { FileType, FileTypeIconConfig } from "./data";
import type { FormatConfig } from "../types/upload.types";

export function getBasename(path?: string | null): string {
    if (!path) return "";

    // Normalize and split both Unix and Windows paths
    const parts = path.split("/").pop()?.split("\\").pop();

    return parts || "";
}

/** Like getBasename but strips the last extension (e.g. "roads.geojson" → "roads") */
export function getStem(path?: string | null): string {
    const base = getBasename(path);
    const dot = base.lastIndexOf(".");
    return dot > 0 ? base.slice(0, dot) : base;
}

export type FileClassification = {
    ext: string;
    fileType: FileType;
    icon: FileTypeIconConfig;
    label: string;
    isRaster: boolean;
    isVector: boolean;
    isTable: boolean;
    isMap: boolean;
    isPdf: boolean;
    isWord: boolean;
    isExcel: boolean;
    isPowerPoint: boolean;
    isGdb: boolean;
};

export type FileClassificationOptions = {
    isGeoParquet?: boolean;
    kind?: string;  // Logical type from backend: vector | raster | tabular | document
    file_format?: string; // Canonical format from backend
    supportedFormats?: Record<string, FormatConfig>; // Optional dynamic formats
};

export const classifyFile = (
    name: string,
    options: FileClassificationOptions = {}
): FileClassification => {
    const lowerName = name.toLowerCase();
    const ext = "." + (lowerName.split(".").pop() || "");

    // 1. Resolve format info from supportedFormats if provided
    let formatInfo: FormatConfig | undefined = undefined;
    if (options.supportedFormats) {
        formatInfo = Object.values(options.supportedFormats).find(
            (f) =>
                f.primaryExt.toLowerCase() === ext ||
                f.alternatePrimaryExts?.some((alt) => alt.toLowerCase() === ext)
        );
    }

    // 2. Direct classification if Kind or File Format is provided (preferred)
    const knownKind = options.kind?.toLowerCase() || formatInfo?.kind;
    const format = options.file_format?.toLowerCase();

    let isRaster = knownKind === "raster" || format === "cog" || format === "geotiff" || (format === "logical" && knownKind === "raster");
    let isVector = 
        knownKind === "vector" || 
        format === "geoparquet" || 
        format === "pmtiles" || 
        format === "pbf" || 
        format === "shp" || 
        (format === "logical" && knownKind === "vector");
    
    // Vector and tabular files both have tables (attribute tables for vector, data tables for tabular)
    let isTable = 
        knownKind === "tabular" || 
        knownKind === "vector" || 
        format === "csv" || 
        format === "parquet" || 
        (format === "logical" && knownKind !== "raster");
    
    const isPdf = (knownKind === "document" || knownKind === "other" || format === "pdf") && lowerName.endsWith(".pdf");
    const isWord = (knownKind === "document" || knownKind === "other" || format === "docx" || format === "doc") && (lowerName.endsWith(".doc") || lowerName.endsWith(".docx"));
    const isExcel = (knownKind === "tabular" || knownKind === "other" || format === "xlsx" || format === "xls") && (lowerName.endsWith(".xls") || lowerName.endsWith(".xlsx"));
    const isPowerPoint = (knownKind === "document" || knownKind === "other" || format === "pptx" || format === "ppt") && (lowerName.endsWith(".ppt") || lowerName.endsWith(".pptx"));
    // Covers GDB (directory/ZIP) and GPKG — both are container formats with child layers
    const isGdb = format === "gdb" || format === "gpkg" || (knownKind === "vector" && (lowerName.endsWith(".gdb") || lowerName.endsWith(".gdb/")));

    // Refine based on specific formats
    if (format === "cog" || format === "geotiff") isRaster = true;
    if (format === "geoparquet" || format === "pmtiles" || format === "pbf" || format === "shp") isVector = true;
    if (format === "csv" || format === "parquet") isTable = true;

    let isMap = isRaster || isVector;

    let fileType: FileType = "DEFAULT";
    if (isRaster) {
        fileType = "RASTER";
    } else if (isVector) {
        fileType = "VECTOR";
    } else if (isPdf) {
        fileType = "PDF";
    } else if (isWord) {
        fileType = "WORD";
    } else if (isExcel) {
        fileType = "EXCEL";
    } else if (isPowerPoint) {
        fileType = "POWERPOINT";
    }

    let label = "File";
    if (isRaster) {
        label = "Raster";
    } else if (isVector) {
        label = "Vector";
    } else if (isTable) {
        label = "Table";
    } else if (isPdf) {
        label = "PDF";
    } else if (isWord) {
        label = "Word";
    } else if (isExcel) {
        label = "Excel";
    } else if (isPowerPoint) {
        label = "PowerPoint";
    }

    // Special handling for GeoParquet (always Vector/Map)
    if ((ext === ".parquet" && (knownKind === "vector" || options.isGeoParquet)) || format === "geoparquet") {
        isVector = true;
        isMap = true;
        fileType = "VECTOR";
        label = "Vector";
    }

    const icon = FILE_TYPE_ICONS[fileType];

    return {
        ext,
        fileType,
        icon,
        label,
        isRaster,
        isVector,
        isTable,
        isMap,
        isPdf,
        isWord,
        isExcel,
        isPowerPoint,
        isGdb,
    };
};


export const filterToPrimaryFiles = (fileList: SessionFile[], supportedFormats: Record<string, FormatConfig> = {}) => {
    const primaryExts = new Set<string>();
    const alternateToPrimary = new Map<string, string>();
    const allKnownSecondaryExts = new Set<string>();

    Object.values(supportedFormats).forEach((fmt) => {
        const primary = fmt.primaryExt.toLowerCase();
        primaryExts.add(primary);
        
        (fmt.alternatePrimaryExts || []).forEach((alt) => {
            alternateToPrimary.set(alt.toLowerCase(), primary);
        });

        // Track all extensions that are considered secondary/sidecars
        fmt.required.forEach(ext => allKnownSecondaryExts.add(ext.toLowerCase()));
        (fmt.optional || []).forEach(ext => allKnownSecondaryExts.add(ext.toLowerCase()));
    });

    const chosenByBase = new Map<string, SessionFile>();
    const chosenExtByBase = new Map<string, string>();

    // Helper to get stem (filename without ANY extensions)
    const getStem = (name: string) => {
        const base = getBasename(name);
        return base.split(".")[0].toLowerCase();
    };

    const pickPrimaryCandidate = (file: SessionFile, ext: string, stem: string) => {
        const canonicalPrimary = alternateToPrimary.get(ext) || ext;
        const existingExt = chosenExtByBase.get(stem);
        
        if (!existingExt) {
            chosenByBase.set(stem, file);
            chosenExtByBase.set(stem, ext);
            return;
        }

        // Priority: exact primaryExt > alternatePrimaryExt
        const currentIsCanonical = ext === canonicalPrimary;
        const existingIsCanonical = existingExt === canonicalPrimary;

        if (currentIsCanonical && !existingIsCanonical) {
            chosenByBase.set(stem, file);
            chosenExtByBase.set(stem, ext);
        }
    };

    return fileList.filter((file) => {
        const lowerName = file.name.toLowerCase();
        const ext = "." + (lowerName.split(".").pop() || "");
        const stem = getStem(lowerName);

        // 1. If it's a known primary extension, try to pick the best candidate for this stem
        if (primaryExts.has(ext) || alternateToPrimary.has(ext)) {
            pickPrimaryCandidate(file, ext, stem);
            return chosenByBase.get(stem) === file;
        }

        // 2. If it's a known secondary file (like .dbf), hide it
        if (allKnownSecondaryExts.has(ext)) {
            return false;
        }

        // 3. For completely unknown files, show them
        return true;
    });
};
