export const mapColorPalette = [
    "#e6194b", // Red
    "#4363d8", // Blue
    "#f58231", // Orange
    "#911eb4", // Purple
    "#f032e6", // Magenta
    "#000075", // Navy
    "#800000", // Maroon
    "#008080", // Dark Teal
    "#fabebe", // Pink
    "#e6beff", // Lavender
    "#9a6324", // Brown
    "#3cb44b", // Green (Moved down from index 1)
    "#bcf60c", // Lime
    "#fffac8", // Beige
    "#aaffc3", // Mint
    "#808000", // Olive
    "#ffd8b1", // Apricot
    "#a9a9a9", // Grey
    "#ffffff", // White
];

export const SELECTION_COLOR = "#00ffff"; // Electric Cyan
export const FLASH_COLOR = "#ffff00";    // Bright Yellow

const RESERVED_COLORS = new Set([
    SELECTION_COLOR.toLowerCase(),
    FLASH_COLOR.toLowerCase(),
    "#42d4f4", // Cyan variant
    "#ffe119", // Yellow variant
]);

export const getColorForLayer = (index: number) => {
    const total = mapColorPalette.length;
    for (let offset = 0; offset < total; offset += 1) {
        const color = mapColorPalette[(index + offset) % total];
        if (!RESERVED_COLORS.has(color.toLowerCase())) return color;
    }
    return mapColorPalette[index % total];
};

export const getColorForLayerId = (layerId?: string, index = 0) => {
    return getColorForLayer(index);
};
