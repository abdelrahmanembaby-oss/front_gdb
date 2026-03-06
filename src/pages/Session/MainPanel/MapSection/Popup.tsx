import { TABLE_HIDDEN_COLUMNS } from "@/utils/data";
import { getBasename } from "@/utils/files";
import { Popup as MapPopup } from "@vis.gl/react-maplibre";
import React from "react";
import type { PopupInfo } from "@/types/map.types";

interface MapPopupProps {
  popupInfo: PopupInfo | null;
  onClose: () => void;
}

const Popup: React.FC<MapPopupProps> = ({ popupInfo, onClose }) => {
  if (!popupInfo) return null;

  const vectorFeatures = popupInfo.vector ?? [];
  const rasterValues = popupInfo.rasterValues ?? [];
  const showVector = vectorFeatures.length > 0;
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
      <div className="max-w-xs space-y-4">
        {showVector && (
          <div className="space-y-4">
            {vectorFeatures.map((vFeature, index) => {
              // 🚀 Filter out internal technical columns (fid, bbox, etc.)
              const properties = vFeature.properties ?? {};
              const filteredEntries = Object.entries(properties).filter(
                ([k]) => !TABLE_HIDDEN_COLUMNS.includes(k)
              );
              const vectorEntries = filteredEntries.slice(0, 10); // Show up to 10 instead of 5

              return (
                <div key={index} className={index > 0 ? "pt-2 border-t border-gray-100" : ""}>
                  {vFeature.layer && (
                    <div className="font-semibold text-sm mb-2 text-gray-700 border-b pb-1">
                      {vFeature.layer}
                    </div>
                  )}
                  <div className="text-xs max-h-64 overflow-auto">
                    {vectorEntries.map(([k, v]) => (
                      <div key={k} className="mb-1">
                        <span className="font-medium text-gray-600">{k}:</span>{" "}
                        <span className="text-gray-800">{String(v)}</span>
                      </div>
                    ))}
                    {filteredEntries.length > 10 && (
                      <div className="text-sm text-gray-500 pt-1 italic">…and more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {showRaster && (
          <div>
            <div className="font-semibold text-xs text-gray-700 mb-1 border-b pb-1">
              Raster DN Values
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
                    // If still loading, we might not have bands yet
                    if (isRasterLoading) {
                      return (
                        <tr key={row.name} className="border-t">
                          <td
                            className="px-2 py-1 text-gray-700 truncate max-w-[160px]"
                            title={row.name}
                          >
                            {getBasename(row.name)}
                          </td>
                          <td className="px-2 py-1 text-right text-gray-900">
                            Loading...
                          </td>
                        </tr>
                      );
                    }

                    if (!row.bands || row.bands.length === 0) {
                      return (
                        <tr key={row.name} className="border-t">
                          <td
                            className="px-2 py-1 text-gray-700 truncate max-w-[160px]"
                            title={row.name}
                          >
                            {getBasename(row.name)}
                          </td>
                          <td className="px-2 py-1 text-right text-gray-500">
                            No data
                          </td>
                        </tr>
                      );
                    }

                    return row.bands.map((band, idx) => {
                      const isFirst = idx === 0;
                      const isMultiBand = row.bands.length > 1;

                      return (
                        <tr
                          key={`${row.name}-${band.name}-${idx}`}
                          className={isFirst ? "border-t" : ""}
                        >
                          <td
                            className="px-2 py-1 text-gray-700 truncate max-w-[140px]"
                            title={getBasename(row.name)}
                          >
                            {isFirst ? (
                              <span className="font-medium text-gray-800">
                                {getBasename(row.name)}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-2 py-1 text-right text-gray-900 whitespace-nowrap">
                            <span className="font-semibold">
                              {Number.isFinite(band.value)
                                ? band.value
                                : "No data"}
                            </span>
                            {isMultiBand && (
                              <span className="text-gray-500 ml-1.5 text-[10px]">
                                ({band.name})
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    });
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
