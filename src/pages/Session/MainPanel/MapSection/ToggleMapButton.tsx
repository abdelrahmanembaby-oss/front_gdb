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
        cursor-grab absolute top-2 left-1/2 transform -translate-x-1/2 z-50 
        flex items-center space-x-2 px-4 py-2 bg-[#2C798C]
        text-white text-sm rounded-full shadow-lg 
        hover:shadow-xl hover:scale-105 transition-all duration-200
      `}
    >
      {isMapExpanded ? (
        <>
          <span>Hide Map</span>
        </>
      ) : (
        <>
          <span>Show Map</span>
        </>
      )}
    </button>
  );
};

export default ToggleMapButton;
