export const mapColorPalette = [
    "#1f77b4",
    "#ff7f0e",
    "#2ca02c",
    "#d62728",
    "#9467bd",
    "#8c564b",
    "#e377c2",
    "#7f7f7f",
    "#bcbd22",
    "#17becf",
    "#393b79",
    "#637939",
    "#8c6d31",
    "#843c39",
    "#7b4173",
    "#3182bd",
    "#e6550d",
    "#31a354",
    "#756bb1",
    "#636363",
];

export const SELECTION_COLOR = "#1eb3a9";

const RESERVED_COLORS = new Set([SELECTION_COLOR.toLowerCase()]);

const hashString = (value: string) => {
    let hash = 0;
    for (let i = 0; i < value.length; i += 1) {
        hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
};

export const getColorForLayer = (index: number) => {
    const total = mapColorPalette.length;
    for (let offset = 0; offset < total; offset += 1) {
        const color = mapColorPalette[(index + offset) % total];
        if (!RESERVED_COLORS.has(color.toLowerCase())) return color;
    }
    return mapColorPalette[index % total];
};

export const getColorForLayerId = (layerId?: string, fallbackIndex = 0) => {
    if (!layerId) return getColorForLayer(fallbackIndex);
    const baseIndex = hashString(layerId);
    return getColorForLayer(baseIndex);
};
