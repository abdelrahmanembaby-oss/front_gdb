import { useState } from "react";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";
import rasterGrid from "../../../../assets/images/grid.svg";

const Legend: React.FC<{
    geojsonData: Record<string, any> | null;
    rasterUrls: { url: string; name: string }[];
    getColorForLayer: (index: number) => string;
}> = ({ geojsonData, rasterUrls, getColorForLayer }) => {
    const [collapsed, setCollapsed] = useState(false);

    // Helper to strip extension from filename
    const stripExtension = (filename: string) =>
        filename.replace(/\.[^/.]+$/, "");

    const hasContent =
        (geojsonData && Object.keys(geojsonData).length > 0) ||
        rasterUrls.length > 0;

    // If nothing to show, render nothing
    if (!hasContent) return null;

    return (
        <div className="absolute bottom-4 left-4 bg-white/90 rounded-md shadow-md w-[180px] overflow-hidden text-sm">
            {/* Header / Toggle */}
            <div
                className="flex justify-between items-center px-3 py-1.5 cursor-pointer select-none"
                onClick={() => setCollapsed((prev) => !prev)}
            >
                <span className="font-semibold text-sm">Legend</span>
                {collapsed ? (
                    <FaChevronUp className="w-4 h-4" />
                ) : (
                    <FaChevronDown className="w-4 h-4" />
                )}
            </div>

            {/* Content */}
            <div
                className={`transition-all duration-150 ease-in-out ${collapsed
                        ? "max-h-0 p-0 opacity-0"
                        : "max-h-[450px] p-2.5 opacity-100"
                    }`}
            >
                {/* Vector layers */}
                {geojsonData &&
                    Object.keys(geojsonData).map((filename, i) => (
                        <div key={filename} className="mb-1.5 flex items-center gap-1.5">
                            <div
                                className="w-3 h-3 inline-block flex-shrink-0"
                                style={{ backgroundColor: getColorForLayer(i) }}
                            />
                            <div
                                className="font-medium text-xs truncate"
                                title={stripExtension(filename)}
                            >
                                {stripExtension(filename)}
                            </div>
                        </div>
                    ))}

                {/* Raster layers */}
                {rasterUrls.length > 0 &&
                    rasterUrls.map((raster, i) => (
                        <div key={i} className="mb-1.5 flex items-center gap-1.5">
                            <img
                                src={rasterGrid}
                                alt="Raster legend"
                                className="w-3 h-3 inline-block flex-shrink-0"
                            />
                            <div
                                className="font-medium text-xs truncate"
                                title={stripExtension(raster.name)}
                            >
                                {stripExtension(raster.name)}
                            </div>
                        </div>
                    ))}
            </div>
        </div>
    );
};

export default Legend;
