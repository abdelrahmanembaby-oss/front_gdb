import { useDispatch } from "react-redux";

import MapDrawer from "./MapDrawer";
import ToggleMapButton from "./ToggleMapButton";

import { useParams } from "react-router-dom";
import { useAuth } from "../../../../hooks/useAuth";
import {
  toggleExpanded
} from "../../../../redux/slices/mapSlice";


export default function MapSection({ currentMapHeight, isDragging, handleMouseDown, isMapExpanded }) {
  const dispatch = useDispatch();
  const { id: sessionId } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();

  const toggleMap = () => dispatch(toggleExpanded());

  if (!isAuthenticated || !sessionId) {
    return null;
  }

  return (
    <>
      <ToggleMapButton
        isMapExpanded={isMapExpanded}
        toggleMap={toggleMap}
      />

      {isMapExpanded && (
        <div
          className="relative"
          style={{
            height: `${currentMapHeight}%`,
            minHeight: "10%",
            transition: isDragging ? "none" : "height 0.2s ease-in-out",
          }}
        >
          <MapDrawer isExpanded={isMapExpanded} />

          <div
            className={`z-20 absolute -bottom-2 left-0 right-0 h-2 cursor-ns-resize bg-gray-200 hover:bg-gray-300 transition-colors duration-200 flex items-center justify-center group ${isDragging ? "bg-blue-300" : ""
              }`}
            onMouseDown={handleMouseDown}
          >
            <div className="w-12 h-1 bg-gray-400 rounded-full group-hover:bg-gray-600 transition-colors duration-200"></div>
          </div>
        </div>
      )}
    </>
  );
}