import type { SessionFile } from "../types/session.types";
import { SUPPORTED_FORMATS } from "./data";

export function getBasename(path?: string | null): string {
    if (!path) return "";

    // Normalize and split both Unix and Windows paths
    const parts = path.split("/").pop()?.split("\\").pop();

    return parts || "";
}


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


const stripExtension = (filename: string) =>
    filename.replace(/\.[^/.]+$/, "");