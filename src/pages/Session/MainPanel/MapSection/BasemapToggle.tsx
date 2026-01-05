import { useMap } from "@vis.gl/react-maplibre";
import React, { useEffect, useState } from "react";
import { FaGlobeAmericas, FaMap } from "react-icons/fa";
import { basemaps } from "../../../../utils/data";

const BasemapToggle: React.FC = () => {
    const { current: mapRef } = useMap();
    const [selected, setSelected] = useState(basemaps[0].id);
    const [open, setOpen] = useState(false);

    const stripNameKeys = (value: any): any => {
        if (Array.isArray(value)) {
            return value.map(stripNameKeys);
        }
        if (!value || typeof value !== "object") return value;

        const cleaned: Record<string, any> = {};
        Object.entries(value).forEach(([key, val]) => {
            if (key === "name") return;
            cleaned[key] = stripNameKeys(val);
        });
        return cleaned;
    };

    useEffect(() => {
        if (!mapRef) return;
        const map = mapRef.getMap();
        const chosen = basemaps.find((b) => b.id === selected);
        if (!chosen) return;

        const applyStyle = async () => {
            try {
                if (chosen.styleUrl.startsWith("http")) {
                    if (chosen.styleUrl.includes("api.mapbox.com/styles/")) {
                        const res = await fetch(chosen.styleUrl);
                        if (!res.ok) throw new Error("Failed to fetch Mapbox style");
                        const rawStyle = await res.json();
                        const style = stripNameKeys(rawStyle);
                        map.setStyle(style);
                        return;
                    }

                    map.setStyle(chosen.styleUrl);
                    return;
                }

                // Parse inline JSON for Esri raster
                map.setStyle(JSON.parse(chosen.styleUrl));
            } catch (err) {
                console.error("Error applying basemap:", err);
            }
        };

        applyStyle();
    }, [selected, mapRef]);

    return (
        <div className="absolute top-28 right-2.5 z-50">
            {/* Main toggle button */}
            <button
                title="Change basemap"
                className="cursor-pointer w-[29px] h-[29px] flex items-center justify-center bg-white rounded shadow-md hover:bg-gray-50 transition-colors"
                onClick={() => setOpen(!open)}
            >
                <FaMap size={13} className="text-gray-700 text-base" />
            </button>

            {/* Dropdown menu */}
            {open && (
                <div className="absolute top-full right-0 mt-0 bg-white rounded-md shadow-lg overflow-hidden min-w-[160px] border border-gray-200">
                    {basemaps.map((b) => (
                        <button
                            key={b.id}
                            className={`cursor-pointer w-full px-4 py-2.5 text-sm flex items-center gap-3 transition-colors ${selected === b.id
                                ? "bg-blue-50 text-blue-700 font-medium"
                                : "text-gray-700 hover:bg-gray-50"
                                }`}
                            onClick={() => {
                                setSelected(b.id);
                                setOpen(false);
                            }}
                        >
                            <div className="flex items-center justify-center w-3">
                                {b.id === "satellite" ? (
                                    <FaGlobeAmericas className="text-current" />
                                ) : (
                                    <FaMap className="text-current" />
                                )}
                            </div>
                            <span className="text-xs">{b.name}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default BasemapToggle;
