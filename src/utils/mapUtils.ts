/**
 * Resolves a canonical geometry type string from a vector layer metadata entry.
 * The `id` field heuristic handles tile sources that embed the geometry type in
 * the layer id (e.g. "buildings_point") rather than in the `geometry` field.
 */
/**
 * Resolves a canonical geometry type string from a vector layer metadata entry.
 *
 * Resolution order:
 * 1. If the layer `id` contains "point" (tile servers often embed type in name), return "Point"
 * 2. "Unknown" (TileJSON's "I don't know" sentinel) → fall back to "Polygon" as the safest default
 * 3. Otherwise return the raw geometry string (handles Point, MultiPoint, LineString,
 *    MultiLineString, Polygon, MultiPolygon, GeometryCollection)
 */
export const resolveGeometryType = (meta: { id: string; geometry?: string }): string => {
  if (meta.id.toLowerCase().includes("point")) return "Point";
  const geom = meta.geometry?.trim();
  if (!geom || geom.toLowerCase() === "unknown") return "Polygon";
  return geom;
};

export const parseNumberValue = (value: unknown): number | null => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

export const extractBandValues = (
  payload: any
): { name: string; value: number }[] => {
  if (!payload || typeof payload !== "object") return [];

  // Standard Titiler response (titiler-core >= 0.24.1)
  // Model: { coordinates: number[], values: number[], band_names: string[] }
  if (Array.isArray(payload.values)) {
    const bandNames = Array.isArray(payload.band_names)
      ? payload.band_names
      : [];
    return payload.values
      .map((val: any, idx: number) => {
        const num = parseNumberValue(val);
        if (num === null) return null;
        return {
          name: bandNames[idx] || `Band ${idx + 1}`,
          value: num,
        };
      })
      .filter(Boolean) as { name: string; value: number }[];
  }

  return [];
};
