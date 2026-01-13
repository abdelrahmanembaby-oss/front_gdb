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
};

export const classifyFile = (
    name: string,
    options: FileClassificationOptions = {}
): FileClassification => {
    const lowerName = name.toLowerCase();
    const ext = "." + (lowerName.split(".").pop() || "");

    const isRaster = RASTER_FILE_EXTS.some((e) => lowerName.endsWith(e));
    let isVector = VECTOR_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isTable = TABLE_FILE_EXTS.some((e) => lowerName.endsWith(e));
    let isMap = MAP_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isPdf = PDF_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isWord = WORD_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isExcel = EXCEL_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isPowerPoint = POWERPOINT_FILE_EXTS.some((e) => lowerName.endsWith(e));
    const isGdb = lowerName.endsWith(".gdb");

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

    if (ext == ".parquet" && options.isGeoParquet) {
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
    const primaryExts = Object.values(SUPPORTED_FORMATS).map((fmt) =>
        fmt.primaryExt.toLowerCase()
    );

    const seenBaseNames = new Set<string>();

    return fileList.filter((file) => {
        const lowerName = file.name.toLowerCase();
        const ext = "." + (lowerName.split(".").pop() || "");

        // Show primary files only once per base name
        if (primaryExts.includes(ext)) {
            if (seenBaseNames.has(file.name)) return false; // exact name check
            seenBaseNames.add(file.name);
            return true;
        }

        // Check if file belongs to a known multi-file format (like .dbf/.shx)
        const isKnown = Object.values(SUPPORTED_FORMATS).some((fmt) => {
            const allKnown = [
                fmt.primaryExt.toLowerCase(),
                ...fmt.required.map((e) => e.toLowerCase()),
                ...(fmt.optional?.map((e) => e.toLowerCase()) || []),
            ];
            return allKnown.includes(ext);
        });

        return !isKnown; // show unknown files
    });
};
