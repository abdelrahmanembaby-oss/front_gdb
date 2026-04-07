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
};

export type FileClassificationOptions = {
    isGeoParquet?: boolean;
    kind?: string;  // Asset kind from backend: vector | raster | tabular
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

    const isRaster = knownKind === "raster" || format === "cog" || format === "geotiff";
    const isVector = 
        knownKind === "vector" || 
        format === "geoparquet" || 
        format === "pmtiles" || 
        format === "pbf" || 
        format === "shp" || 
        (ext === ".parquet" && (knownKind === "vector" || options.isGeoParquet)) || 
        format === "geoparquet";
    
    // Vector and tabular files both have tables (attribute tables for vector, data tables for tabular)
    const isTable = 
        isVector ||
        knownKind === "tabular" || 
        format === "csv" || 
        format === "parquet";
    
    const isMap = isRaster || isVector;

    let fileType: FileType = "DEFAULT";
    if (isRaster) fileType = "RASTER";
    else if (isVector) fileType = "VECTOR";
    else if (isTable) fileType = "TABULAR";

    let label = "File";
    if (isRaster) label = "Raster";
    else if (isVector) label = "Vector";
    else if (isTable) {
        if (format === "csv") label = "CSV";
        else if (format === "parquet" && knownKind === "tabular") label = "Parquet";
        else label = "Table";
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

    // Helper to get stem by stripping only the final extension.
    // Multi-dot basenames like "wc2.1_2.5m_bio_5.tif" must remain
    // "wc2.1_2.5m_bio_5", not collapse to "wc2".
    const getStem = (name: string) => {
        const base = getBasename(name);
        const dot = base.lastIndexOf(".");
        const stem = dot > 0 ? base.slice(0, dot) : base;
        return stem.toLowerCase();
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
