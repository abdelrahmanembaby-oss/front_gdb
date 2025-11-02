// src/components/Map/Popup.tsx
import React from "react";
import { Popup as MapPopup } from "@vis.gl/react-maplibre";

interface MapPopupProps {
  popupInfo: {
    lng: number;
    lat: number;
    properties: Record<string, any>;
    layer?: string;
  } | null;
  onClose: () => void;
}

const Popup: React.FC<MapPopupProps> = ({ popupInfo, onClose }) => {
  if (!popupInfo) return null;

  const entries = Object.entries(popupInfo.properties ?? {}).slice(0, 5);

  return (
    <MapPopup
      longitude={popupInfo.lng}
      latitude={popupInfo.lat}
      onClose={onClose}
      closeButton
      closeOnClick={false}
    >
      <div className="max-w-xs">
        {popupInfo.layer && (
          <div className="font-semibold text-sm mb-2 text-gray-700 border-b pb-1">
            {popupInfo.layer}
          </div>
        )}
        <div className="text-xs max-h-64 overflow-auto">
          {entries.map(([k, v]) => (
            <div key={k} className="mb-1">
              <span className="font-medium text-gray-600">{k}:</span>{" "}
              <span className="text-gray-800">{String(v)}</span>
            </div>
          ))}
          {Object.keys(popupInfo.properties).length > 5 && (
            <div className="text-sm text-gray-500">…and more</div>
          )}
        </div>
      </div>
    </MapPopup>
  );
};

export default Popup;
