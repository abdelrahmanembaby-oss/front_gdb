import type { SessionFile } from "../types/session.types";
import {
    EXCEL_FILE_EXTS,
    FILE_TYPE_ICONS,
    MAP_FILE_EXTS,
    PDF_FILE_EXTS,
    POWERPOINT_FILE_EXTS,
    RASTER_FILE_EXTS,
    SUPPORTED_FORMATS,
    TABLE_FILE_EXTS,
    VECTOR_FILE_EXTS,
    WORD_FILE_EXTS,
} from "./data";
import type { FileType, FileTypeIconConfig } from "./data";

export function getBasename(path?: string | null): string {
    if (!path) return "";

    // Normalize and split both Unix and Windows paths
    const parts = path.split("/").pop()?.split("\\").pop();

    return parts || "";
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
};

export const classifyFile = (
    name: string,
    options: FileClassificationOptions = {}
): FileClassification => {
    const lowerName = name.toLowerCase();
    const ext = "." + (lowerName.split(".").pop() || "");

    // 1. Direct classification if Kind is provided (preferred)
    const knownKind = options.kind?.toLowerCase();
    const isRaster = knownKind === "raster" || RASTER_FILE_EXTS.some((e) => lowerName.endsWith(e));
    let isVector = knownKind === "vector" || VECTOR_FILE_EXTS.some((e) => lowerName.endsWith(e));
    // Vector and tabular files both have tables (attribute tables for vector, data tables for tabular)
    const isTable = knownKind === "tabular" || knownKind === "vector" || TABLE_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isPdf = knownKind === "document" && lowerName.endsWith(".pdf") || PDF_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isWord = WORD_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isExcel = EXCEL_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isPowerPoint = POWERPOINT_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isGdb = (knownKind === "vector" && lowerName.endsWith(".gdb")) || lowerName.endsWith(".gdb");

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

    // Special handling for GeoParquet
    if (ext === ".parquet" && (knownKind === "vector" || options.isGeoParquet)) {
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


export const filterToPrimaryFiles = (fileList: SessionFile[]) => {
    const primaryExts = new Set<string>();
    const alternateToPrimary = new Map<string, string>();
    const allKnownSecondaryExts = new Set<string>();

    Object.values(SUPPORTED_FORMATS).forEach((fmt) => {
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
