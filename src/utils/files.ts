export function getBasename(path?: string | null): string {
    if (!path) return "";

    // Normalize and split both Unix and Windows paths
    const parts = path.split("/").pop()?.split("\\").pop();

    return parts || "";
}
