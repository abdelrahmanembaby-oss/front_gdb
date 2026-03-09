import { useMap } from "@vis.gl/react-maplibre";
import { AnimatePresence, motion } from "framer-motion";
import React, { useEffect, useState } from "react";
import { FaGlobeAmericas, FaMap } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { selectCurrentBasemapId, setCurrentBasemapId } from "../../../../redux/slices/mapSlice";
import { basemaps } from "../../../../utils/data";

const BasemapToggle: React.FC = () => {
    const dispatch = useDispatch();
    const { current: mapRef } = useMap();
    const selected = useSelector(selectCurrentBasemapId);
    const [open, setOpen] = useState(false);

    const setSelected = (id: string) => {
        dispatch(setCurrentBasemapId(id));
    };

    useEffect(() => {
        if (!mapRef) return;
        const map = mapRef.getMap();
        const chosen = basemaps.find((b) => b.id === selected);
        if (!chosen) return;

        const applyStyle = async () => {
            try {
                if (
                    chosen.styleUrl.startsWith("http") ||
                    chosen.styleUrl.startsWith("mapbox://")
                ) {
                    map.setStyle(chosen.styleUrl, { diff: false });
                    return;
                }

                map.setStyle(JSON.parse(chosen.styleUrl), { diff: false });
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
            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -10 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        className="absolute top-full right-0 mt-1 bg-white rounded-md shadow-lg overflow-hidden min-w-[160px] border border-gray-200 origin-top-right"
                    >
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
                                    {b.id === "mapbox_satellite" ? (
                                        <FaGlobeAmericas className="text-current" />
                                    ) : (
                                        <FaMap className="text-current" />
                                    )}
                                </div>
                                <span className="text-xs">{b.name}</span>
                            </button>
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default BasemapToggle;
