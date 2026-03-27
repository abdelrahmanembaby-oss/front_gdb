import { TABLE_HIDDEN_COLUMNS } from "@/utils/data";
import { getBasename } from "@/utils/files";
import { Popup as MapPopup } from "@vis.gl/react-maplibre";
import React from "react";
import { useParams } from "react-router-dom";
import type { PopupInfo } from "@/types/map.types";
import api from "@/axios/Axios";
import { useDispatch, useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import {
  openTable,
  setJumpToFeature,
  setSelectedFeatureFidsForAsset,
  clearSelectedFeatureFids,
  selectActiveTableFile,
} from "@/redux/slices/mapSlice";
import type { SessionFile } from "@/types/session.types";

interface MapPopupProps {
  popupInfo: PopupInfo | null;
  onClose: () => void;
}

const Popup: React.FC<MapPopupProps> = ({ popupInfo, onClose }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const activeTableFile = useSelector(selectActiveTableFile);

  const { data: sessionFiles } = useQuery<SessionFile[]>({
    queryKey: ["allFiles", sessionId],
    queryFn: async () => {
      const res = await api.get("/files", { params: { session_id: sessionId } });
      return res.data.files || [];
    },
    enabled: !!sessionId,
    staleTime: 30000,
  });

  const vectorFeatureDetailsKey = React.useMemo(
    () =>
      (popupInfo?.vector || [])
        .filter((f) => f.assetId && f.fid != null)
        .map((f) => `${f.assetId}:${String(f.fid)}`)
        .sort()
        .join("|"),
    [popupInfo?.vector]
  );

  const {
    data: vectorFeatureDetails = {},
    isLoading: isVectorDetailsLoading,
    isFetching: isVectorDetailsFetching,
  } = useQuery<Record<string, Record<string, any>>>({
    queryKey: ["popup-feature-details", sessionId, vectorFeatureDetailsKey],
    queryFn: async () => {
      if (!sessionId || !popupInfo?.vector?.length) return {};

      const grouped = new Map<string, string[]>();
      for (const feature of popupInfo.vector) {
        if (!feature.assetId || feature.fid == null) continue;
        const key = feature.assetId;
        const fid = String(feature.fid);
        const current = grouped.get(key) || [];
        if (!current.includes(fid)) current.push(fid);
        grouped.set(key, current);
      }

      const details: Record<string, Record<string, any>> = {};
      await Promise.all(
        Array.from(grouped.entries()).map(async ([assetId, fids]) => {
          const { data } = await api.get("/files/features", {
            params: {
              session_id: sessionId,
              asset_id: assetId,
              fids: fids.join(","),
            },
          });
          for (const feature of data?.features || []) {
            details[`${assetId}:${String(feature.fid)}`] = feature.properties || {};
          }
        })
      );
      return details;
    },
    enabled: !!sessionId && !!vectorFeatureDetailsKey,
    staleTime: 30000,
  });

  if (!popupInfo) return null;

  const vectorFeatures = popupInfo.vector ?? [];
  const rasterValues = popupInfo.rasterValues ?? [];
  const showVector = vectorFeatures.length > 0;
  const showRaster = rasterValues.length > 0;
  const isRasterLoading = popupInfo.rasterValuesLoading === true;

  const handleViewInTable = (vFeature: NonNullable<PopupInfo["vector"]>[number]) => {
    if (!vFeature.assetId || vFeature.fid == null) return;

    const fid = String(vFeature.fid);
    const file = sessionFiles?.find((f) => f.asset_id === vFeature.assetId);

    if (file && activeTableFile?.asset_id !== file.asset_id) {
      dispatch(openTable(file));
    }

    dispatch(clearSelectedFeatureFids(undefined));
    dispatch(setSelectedFeatureFidsForAsset({
      assetId: vFeature.assetId,
      fids: [fid],
    }));

    dispatch(setJumpToFeature({ assetId: vFeature.assetId, fid }));
    onClose();
  };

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
              const detailKey =
                vFeature.assetId && vFeature.fid != null
                  ? `${vFeature.assetId}:${String(vFeature.fid)}`
                  : "";
              const fetchedProperties = detailKey ? vectorFeatureDetails[detailKey] : null;
              const isFeatureDetailsLoading =
                !!detailKey &&
                !fetchedProperties &&
                (isVectorDetailsLoading || isVectorDetailsFetching);
              const properties = fetchedProperties || vFeature.properties || {};
              const filteredEntries = Object.entries(properties).filter(
                ([k]) => !TABLE_HIDDEN_COLUMNS.includes(k)
              );
              const preview = filteredEntries.slice(0, 8);

              return (
                <div key={index} className={index > 0 ? "pt-2 border-t border-gray-100" : ""}>
                  {vFeature.layer && (
                    <div className="font-semibold text-sm mb-2 text-gray-700 border-b pb-1">
                      {vFeature.layer}
                    </div>
                  )}
                  <div className="text-xs">
                    {vFeature.thematicValueField && properties[vFeature.thematicValueField] !== undefined && (
                      <div className="mb-1">
                        <span className="font-medium text-gray-600">{vFeature.thematicValueField}:</span>{" "}
                        <span className="text-gray-800">{String(properties[vFeature.thematicValueField])}</span>
                      </div>
                    )}
                    {isFeatureDetailsLoading && (
                      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                        Loading feature details...
                      </div>
                    )}
                    {!isFeatureDetailsLoading && preview.map(([k, v]) => (
                      <div key={k} className="mb-1">
                        <span className="font-medium text-gray-600">{k}:</span>{" "}
                        <span className="text-gray-800">{String(v)}</span>
                      </div>
                    ))}
                    {!isFeatureDetailsLoading && !preview.length && (
                      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                        No attributes available for this feature.
                      </div>
                    )}
                  </div>
                  {vFeature.assetId && vFeature.fid != null && (
                    <button
                      className="mt-2 text-[10px] font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                      onClick={() => handleViewInTable(vFeature)}
                    >
                      View in table →
                    </button>
                  )}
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
                    <th className="px-2 py-1 text-left font-medium text-gray-600">Layer</th>
                    <th className="px-2 py-1 text-right font-medium text-gray-600">DN</th>
                  </tr>
                </thead>
                <tbody>
                  {rasterValues.map((row) => {
                    if (isRasterLoading) {
                      return (
                        <tr key={row.name} className="border-t">
                          <td className="px-2 py-1 text-gray-700 truncate max-w-[160px]" title={row.name}>
                            {getBasename(row.name)}
                          </td>
                          <td className="px-2 py-1 text-right text-gray-900">Loading...</td>
                        </tr>
                      );
                    }

                    if (!row.bands || row.bands.length === 0) {
                      return (
                        <tr key={row.name} className="border-t">
                          <td className="px-2 py-1 text-gray-700 truncate max-w-[160px]" title={row.name}>
                            {getBasename(row.name)}
                          </td>
                          <td className="px-2 py-1 text-right text-gray-500">No data</td>
                        </tr>
                      );
                    }

                    return row.bands.map((band, idx) => {
                      const isFirst = idx === 0;
                      const isMultiBand = row.bands.length > 1;
                      return (
                        <tr key={`${row.name}-${band.name}-${idx}`} className={isFirst ? "border-t" : ""}>
                          <td className="px-2 py-1 text-gray-700 truncate max-w-[140px]" title={getBasename(row.name)}>
                            {isFirst ? (
                              <span className="font-medium text-gray-800">{getBasename(row.name)}</span>
                            ) : null}
                          </td>
                          <td className="px-2 py-1 text-right text-gray-900 whitespace-nowrap">
                            <span className="font-semibold">
                              {Number.isFinite(band.value) ? band.value : "No data"}
                            </span>
                            {isMultiBand && (
                              <span className="text-gray-500 ml-1.5 text-[10px]">({band.name})</span>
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
