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
