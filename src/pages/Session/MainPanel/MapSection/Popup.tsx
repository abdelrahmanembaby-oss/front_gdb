import { TABLE_HIDDEN_COLUMNS } from "@/utils/data";
import { queryKeys } from "@/utils/queryKeys";
import { getBasename } from "@/utils/files";
import { Popup as MapPopup } from "@vis.gl/react-maplibre";
import React from "react";
import { useParams } from "react-router-dom";
import type { PopupInfo } from "@/types/map.types";
import api from "@/axios/Axios";
import { useDispatch, useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import { Spinner } from "@heroui/react";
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
    queryKey: queryKeys.allFiles(sessionId!),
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
  const isRasterLoading = popupInfo.rasterValuesLoading === true;
  const showRaster = rasterValues.length > 0 || isRasterLoading;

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
      maxWidth="none"
      className="z-50"
    >
      <div className="min-w-[260px] max-w-sm overflow-hidden bg-white/90 backdrop-blur-md rounded-lg">
        <div className="px-4 py-3 space-y-4">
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
                const preview = filteredEntries.slice(0, 4);

                return (
                  <div key={index} className={index > 0 ? "pt-3 border-t border-gray-100/50" : ""}>
                    {vFeature.layer && (
                      <div className="flex items-center space-x-2 mb-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        <span className="font-bold text-[13px] text-gray-800 uppercase tracking-tight">
                          {vFeature.layer}
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-1.5">
                      {vFeature.thematicValueField && properties[vFeature.thematicValueField] !== undefined && (
                        <div className="flex justify-between items-start bg-blue-50/50 p-2 rounded border border-blue-100 mb-1">
                          <span className="font-semibold text-[11px] text-blue-700">{vFeature.thematicValueField}</span>
                          <span className="font-bold text-xs text-blue-900">{String(properties[vFeature.thematicValueField])}</span>
                        </div>
                      )}
                      
                      {isFeatureDetailsLoading && (
                        <div className="flex items-center space-x-2 py-2 px-1">
                          <Spinner size="sm" color="primary" />
                          <span className="text-[11px] text-gray-500 font-medium">Loading attributes...</span>
                        </div>
                      )}

                      {!isFeatureDetailsLoading && preview.map(([k, v]) => (
                        <div key={k} className="flex justify-between items-center text-[11px] py-0.5 border-b border-gray-50 last:border-0">
                          <span className="text-gray-500 font-medium mr-4">{k}</span>
                          <span className="text-gray-900 font-semibold truncate max-w-[140px]" title={String(v)}>
                            {String(v)}
                          </span>
                        </div>
                      ))}
                      
                      {!isFeatureDetailsLoading && !preview.length && (
                        <div className="text-[11px] text-gray-400 italic py-1">
                          No attributes found.
                        </div>
                      )}
                    </div>
                    {vFeature.assetId && vFeature.fid != null && (
                      <button
                        className="mt-3 w-full text-[11px] font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 py-1.5 rounded transition-colors duration-200"
                        onClick={() => handleViewInTable(vFeature)}
                      >
                        View in Data Table →
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {showRaster && (
            <div className="pt-1">
              <div className="flex items-center space-x-2 mb-3">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="font-bold text-[13px] text-gray-800 uppercase tracking-tight">
                  Pixel Values
                </span>
              </div>
              
              <table className="min-w-full divide-y divide-gray-100">
                  <thead className="bg-gray-50/80">
                    <tr>
                      <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">Layer</th>
                      <th className="px-3 py-2 text-right text-[10px] font-bold text-gray-500 uppercase tracking-wider">DN Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {rasterValues.length === 0 && isRasterLoading && (
                      <tr>
                        <td colSpan={2} className="px-4 py-6">
                          <div className="flex flex-col items-center justify-center space-y-2">
                            <Spinner size="sm" color="success" />
                            <span className="text-[11px] font-medium text-gray-400">Sampling rasters...</span>
                          </div>
                        </td>
                      </tr>
                    )}
                    
                    {rasterValues.map((row) => {
                      if (isRasterLoading) {
                        return (
                          <tr key={row.name}>
                            <td className="px-3 py-2 text-[11px] text-gray-700 font-medium truncate max-w-[140px]" title={row.name}>
                              {getBasename(row.name)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="flex justify-end">
                                <Spinner size="sm" color="success" className="scale-75 origin-right" />
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      if (!row.bands || row.bands.length === 0) {
                        return (
                          <tr key={row.name}>
                            <td className="px-3 py-2 text-[11px] text-gray-700 font-medium truncate max-w-[140px]" title={row.name}>
                              {getBasename(row.name)}
                            </td>
                            <td className="px-3 py-2 text-right text-[11px] text-gray-400 italic">No data</td>
                          </tr>
                        );
                      }

                      return row.bands.map((band, idx) => {
                        const isFirst = idx === 0;
                        const isMultiBand = row.bands.length > 1;
                        return (
                          <tr key={`${row.name}-${band.name}-${idx}`} className={isFirst ? "bg-white" : "bg-gray-50/30"}>
                            <td className="px-3 py-2 text-[11px] text-gray-700 truncate max-w-[130px]" title={getBasename(row.name)}>
                              {isFirst ? (
                                <span className="font-semibold text-gray-800">{getBasename(row.name)}</span>
                              ) : null}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <span className="font-bold text-xs text-gray-900">
                                {Number.isFinite(band.value) ? (
                                  Number.isInteger(band.value) ? band.value : band.value.toFixed(4)
                                ) : "No data"}
                              </span>
                              {isMultiBand && (
                                <span className="text-gray-400 ml-1.5 text-[9px] font-medium">({band.name})</span>
                              )}
                            </td>
                          </tr>
                        );
                      });
                    })}
                  </tbody>
                </table>
            </div>
          )}
          
          {!showVector && !showRaster && (
             <div className="flex flex-col items-center justify-center py-6 px-4 space-y-3">
               <div className="p-3 bg-gray-50 rounded-full">
                 <svg className="w-6 h-6 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                 </svg>
               </div>
               <div className="text-center">
                 <p className="text-xs font-bold text-gray-500">No data at this location</p>
                 <p className="text-[10px] text-gray-400 mt-1">Try clicking on a visible feature or raster</p>
               </div>
             </div>
          )}
        </div>
      </div>
    </MapPopup>
  );
};

export default Popup;

