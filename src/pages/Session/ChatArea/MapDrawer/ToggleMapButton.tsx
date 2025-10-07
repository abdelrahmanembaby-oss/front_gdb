import React from "react";

interface ToggleMapButtonProps {
    isMapExpanded: boolean;
    toggleMap: () => void;
}

const ToggleMapButton: React.FC<ToggleMapButtonProps> = ({
    isMapExpanded,
    toggleMap,
}) => {
    return (
        <button
            onClick={toggleMap}
            className={`
        absolute top-4 left-1/2 transform -translate-x-1/2 z-50 
        flex items-center space-x-2 px-4 py-2 
        bg-purple-500 
        text-white font-medium text-sm rounded-full shadow-lg 
        hover:shadow-xl hover:scale-105 transition-all duration-200
      `}
        >
            {isMapExpanded ? (
                <>
                    <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        viewBox="0 0 24 24"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19 12H5"
                        />
                    </svg>
                    <span>Hide Map</span>
                </>
            ) : (
                <>
                    <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        viewBox="0 0 24 24"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 5v14m7-7H5"
                        />
                    </svg>
                    <span>Show Map</span>
                </>
            )}
        </button>
    );
};

export default ToggleMapButton;
