import { getBasename } from "@/utils/files";
import { Popup as MapPopup } from "@vis.gl/react-maplibre";
import React from "react";

interface MapPopupProps {
  popupInfo: {
    lng: number;
    lat: number;
    vector?: {
      properties: Record<string, any>;
      layer?: string;
    };
    rasterValues?: Array<{
      name: string;
      value: number | null;
      hit?: boolean;
    }>;
    rasterValuesLoading?: boolean;
  } | null;
  onClose: () => void;
}

const Popup: React.FC<MapPopupProps> = ({ popupInfo, onClose }) => {
  if (!popupInfo) return null;

  const vectorEntries = popupInfo.vector
    ? Object.entries(popupInfo.vector.properties ?? {}).slice(0, 5)
    : [];
  const rasterValues = popupInfo.rasterValues ?? [];
  const showVector = vectorEntries.length > 0;
  const showRaster = rasterValues.length > 0;
  const isRasterLoading = popupInfo.rasterValuesLoading === true;

  return (
    <MapPopup
      longitude={popupInfo.lng}
      latitude={popupInfo.lat}
      onClose={onClose}
      closeButton
      closeOnClick={false}
    >
      <div className="max-w-xs space-y-2">
        {showVector && (
          <div>
            {popupInfo.vector?.layer && (
              <div className="font-semibold text-sm mb-2 text-gray-700 border-b pb-1">
                {popupInfo.vector.layer}
              </div>
            )}
            <div className="text-xs max-h-64 overflow-auto">
              {vectorEntries.map(([k, v]) => (
                <div key={k} className="mb-1">
                  <span className="font-medium text-gray-600">{k}:</span>{" "}
                  <span className="text-gray-800">{String(v)}</span>
                </div>
              ))}
              {popupInfo.vector &&
                Object.keys(popupInfo.vector.properties).length > 5 && (
                  <div className="text-sm text-gray-500">…and more</div>
                )}
            </div>
          </div>
        )}

        {showRaster && (
          <div>
            <div className="font-semibold text-xs text-gray-700 mb-1 border-b pb-1">
              Raster DN Values (Band 1)
            </div>
            <div className="border rounded overflow-hidden">
              <table className="min-w-full text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-2 py-1 text-left font-medium text-gray-600">
                      Layer
                    </th>
                    <th className="px-2 py-1 text-right font-medium text-gray-600">
                      DN
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rasterValues.map((row) => {
                    let displayValue: string | number = "No data";
                    if (isRasterLoading) {
                      displayValue = "Loading...";
                    } else if (
                      row.value !== null &&
                      row.value !== undefined &&
                      Number.isFinite(row.value)
                    ) {
                      displayValue = row.value;
                    }

                    return (
                      <tr key={row.name} className="border-t">
                        <td
                          className="px-2 py-1 text-gray-700 truncate max-w-[160px]"
                          title={row.name}
                        >
                          {getBasename(row.name)}
                        </td>
                        <td className="px-2 py-1 text-right text-gray-900">
                          {displayValue}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </MapPopup>
  );
};

export default Popup;
