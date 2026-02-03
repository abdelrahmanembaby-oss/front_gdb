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

    Object.values(SUPPORTED_FORMATS).forEach((fmt) => {
        const primary = fmt.primaryExt.toLowerCase();
        primaryExts.add(primary);
        (fmt.alternatePrimaryExts || []).forEach((alt) => {
            alternateToPrimary.set(alt.toLowerCase(), primary);
        });
    });

    const chosenByBase = new Map<string, SessionFile>();
    const chosenExtByBase = new Map<string, string>();

    const pickPrimaryCandidate = (file: SessionFile, ext: string, base: string) => {
        const canonicalPrimary = alternateToPrimary.get(ext) || ext;
        const existingExt = chosenExtByBase.get(base);
        if (!existingExt) {
            chosenByBase.set(base, file);
            chosenExtByBase.set(base, ext);
            return;
        }
        const existingIsPrimary = existingExt === canonicalPrimary;
        const currentIsPrimary = ext === canonicalPrimary;
        if (currentIsPrimary && !existingIsPrimary) {
            chosenByBase.set(base, file);
            chosenExtByBase.set(base, ext);
        }
    };

    return fileList.filter((file) => {
        const lowerName = file.name.toLowerCase();
        const ext = "." + (lowerName.split(".").pop() || "");
        const base = getBasename(lowerName);

        if (primaryExts.has(ext) || alternateToPrimary.has(ext)) {
            pickPrimaryCandidate(file, ext, base);
            return chosenByBase.get(base) === file;
        }

        const isKnown = Object.values(SUPPORTED_FORMATS).some((fmt) => {
            const allKnown = [
                fmt.primaryExt.toLowerCase(),
                ...(fmt.alternatePrimaryExts || []).map((e) => e.toLowerCase()),
                ...fmt.required.map((e) => e.toLowerCase()),
                ...(fmt.optional?.map((e) => e.toLowerCase()) || []),
            ];
            return allKnown.includes(ext);
        });

        return !isKnown; // show unknown files
    });
};
