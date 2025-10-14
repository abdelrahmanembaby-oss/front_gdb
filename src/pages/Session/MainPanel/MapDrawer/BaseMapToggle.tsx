import { useState, useRef, useEffect } from "react";

interface BasemapDropdownProps {
    basemap: "osm" | "satellite";
    onChange: (basemap: "osm" | "satellite") => void;
}

const BasemapDropdown: React.FC<BasemapDropdownProps> = ({ basemap, onChange }) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    return (
        <div ref={containerRef} className="absolute top-3 right-3 z-50">
            <button
                onClick={() => setOpen(!open)}
                className="bg-white shadow-sm rounded border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                style={{ boxShadow: '0 0 0 2px rgba(0,0,0,.1)' }}
            >
                <span className="text-xs">▦</span>
                <span>{basemap === "osm" ? "Streets" : "Satellite"}</span>
            </button>

            {open && (
                <div className="mt-2 bg-white border border-gray-300 rounded shadow-lg overflow-hidden min-w-[140px]"
                    style={{ boxShadow: '0 0 0 2px rgba(0,0,0,.1)' }}>
                    {[
                        { key: "osm", label: "Streets" },
                        { key: "satellite", label: "Satellite" }
                    ].map((type) => (
                        <button
                            key={type.key}
                            className={`w-full text-left px-3 py-2 text-sm transition-colors border-b border-gray-200 last:border-b-0 ${basemap === type.key
                                    ? "bg-blue-50 text-blue-700 font-medium"
                                    : "text-gray-700 hover:bg-gray-50"
                                }`}
                            onClick={() => {
                                onChange(type.key as "osm" | "satellite");
                                setOpen(false);
                            }}
                        >
                            {type.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default BasemapDropdown