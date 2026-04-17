import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { selectSelectedLayers, setSelectedFeatureFidsForAsset, clearSelectedFeatureFids, selectSelectionMode } from "@/redux/slices/mapSlice";
import { useRasterTileAccess } from "@/hooks/useRasterTileAccess";
import maplibregl from "maplibre-gl";
import { extractBandValues } from "@/utils/mapUtils";
import type { PopupInfo, RasterValueRow } from "@/types/map.types";
import { LayerType } from "@/constants/layerTypes";

export const useMapClick = () => {
  const [popupInfo, setPopupInfo] = useState<PopupInfo | null>(null);
  const dispatch = useDispatch();

  const selectedLayers = useSelector(selectSelectedLayers);
  const selectionMode = useSelector(selectSelectionMode);
  const { id: sessionId } = useParams<{ id: string }>();
  const clickRequestIdRef = useRef(0);
  const popupInfoRef = useRef<PopupInfo | null>(null);
  const rasterAccessCacheRef = useRef<Record<string, any>>({});

  const { fetchRasterAccess, getRasterAccess } = useRasterTileAccess(sessionId);

  const thematicLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === LayerType.THEMATIC),
    [selectedLayers]
  );

  const vectorLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === LayerType.VECTOR),
    [selectedLayers]
  );

  const rasterLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === LayerType.RASTER),
    [selectedLayers]
  );

  const APP_SOURCE_IDS = useMemo(() => new Set<string>([
    ...vectorLayers.map((l) => l.assetId || l.name),
    ...thematicLayers.map((l) => l.mapConfig?.id).filter(Boolean) as string[],
    ...rasterLayers.map(
      (l) => `cog_source_${(l.assetId || l.name).replace(/[^a-zA-Z0-9_-]/g, "_")}`
    ),
  ]), [vectorLayers, thematicLayers, rasterLayers]);

  const clearSelectionForAssets = useCallback((assetIds: Iterable<string | undefined | null>) => {
    const uniqueAssetIds = Array.from(
      new Set(Array.from(assetIds).filter((assetId): assetId is string => Boolean(assetId)))
    );
    uniqueAssetIds.forEach((assetId) => {
      dispatch(clearSelectedFeatureFids({ assetId }));
    });
  }, [dispatch]);


  const fetchRasterValues = useCallback(
    async (lng: number, lat: number): Promise<RasterValueRow[]> => {
      if (!rasterLayers.length) return [];
      const values = await Promise.all(
        rasterLayers.map(async (layer) => {
          const handle = layer.assetId || layer.name;
          let access = rasterAccessCacheRef.current[handle];
          if (!access) {
            access = await getRasterAccess(handle);
            if (access) rasterAccessCacheRef.current[handle] = access;
          }
          if (!access) {
            return { name: layer.name, bands: [], hit: false };
          }

          // 🔹 Client-side hit test: only query if click is within bounds
          const metadata = access.metadata || layer.metadata;
          const bbox = metadata?.bounds_wgs84 || metadata?.bbox;
          if (bbox) {
            const [minLng, minLat, maxLng, maxLat] = bbox;
            if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) {
              console.log("Skipping raster point fetch (out of bounds)", {
                layer: layer.name,
                lng,
                lat,
                bbox,
              });
              return { name: layer.name, bands: [], hit: false };
            }
          }
          
          const baseUrl = (access.tileBaseUrl || "").replace(/\/tiles\/WebMercatorQuad$/, "").replace(/\/$/, "");

          if (!baseUrl) {
            console.error("No base URL found for raster layer", { access });
            return { name: layer.name, bands: [], hit: false };
          }

          // Build params using standardized backend metadata.
          const buildParams = () => {
            const p = new URLSearchParams({
              coord_crs: "EPSG:4326",
              api_key: access.token,
            });
            if (access.internalToken) {
              p.set("token", access.internalToken);
            }

            // Use the same backend-resolved metadata that RasterLayer uses for rendering.
            // This keeps point inspection consistent with the rendered raster tiles.
            const rasterMeta = access.metadata ?? layer.metadata;
            if (rasterMeta?.titiler_params) {
              const extra = new URLSearchParams(rasterMeta.titiler_params);
              extra.forEach((value, key) => p.append(key, value));
            }
            return p;
          };
          const renderContract = (metadata?.render_contract ?? access.renderContract ?? null) as any;
          const renderType = (renderContract?.render_type || "").toLowerCase();
          const shouldUseStats = renderType === "continuous" && renderContract?.needs_statistics === true;

          const rescaleParams: string[] = [];
          if (shouldUseStats) {
            try {
              const statsParams = buildParams();
              const statsRes = await fetch(`${baseUrl}/statistics?${statsParams.toString()}`);
              if (statsRes.ok) {
                const exprStats = await statsRes.json();
                const entries = Object.values(exprStats || {}) as any[];
                if (entries.length) {
                  const bandStats = entries.map((s: any) => ({
                    p2: s.percentile_2 ?? s.min,
                    p98: s.percentile_98 ?? s.max,
                  }));
                  const isMultiBand = (metadata?.bands?.length ?? 0) > 1 || bandStats.length > 1;
                  if (isMultiBand && bandStats.length >= 3) {
                    const rescaleList = bandStats.slice(0, 3).map(({ p2, p98 }) =>
                      p2 != null && p98 != null ? `${p2},${p98}` : null
                    );
                    if (rescaleList.every(Boolean)) {
                      rescaleParams.push(...(rescaleList as string[]));
                    }
                  } else {
                    const first = bandStats[0];
                    if (first?.p2 != null && first?.p98 != null) {
                      rescaleParams.push(`${first.p2},${first.p98}`);
                    }
                  }
                }
              }
            } catch {
              rescaleParams.length = 0;
            }
          }

          const pointPath = `${lng},${lat}`;
          const buildUrl = () => {
            const params = buildParams();
            for (const value of rescaleParams) {
              params.append("rescale", value);
            }
            const url = `${baseUrl}/point/${encodeURIComponent(pointPath)}?${params.toString()}`;
            return url;
          };
          try {
            const finalUrl = buildUrl();
            let res = await fetch(finalUrl);
            if (res.status === 401 || res.status === 403) {
              const refreshed = await fetchRasterAccess(handle);
              if (refreshed) {
                rasterAccessCacheRef.current[handle] = refreshed;
                // access token updated in buildParams naturally if we closure-bind or re-fetch
                // for simplicity here, we rely on the next call or buildUrl being updated
                res = await fetch(buildUrl());
              }
            }
            if (!res.ok) {
              console.debug("Raster point not in bounds", {
                layer: layer.name,
                status: res.status,
              });
              return { name: layer.name, bands: [], hit: false };
            }
            const payload = await res.json();
            const bands = extractBandValues(payload);
            console.debug("Raster point payload", {
              layer: layer.name,
              status: res.status,
              payload,
              parsedBands: bands,
            });
            return {
              name: layer.name,
              bands,
              hit: bands.length > 0,
            };
          } catch (err) {
            console.debug("Raster point fetch failed", {
              layer: layer.name,
              error: err,
            });
            return { name: layer.name, bands: [], hit: false };
          }
        })
      );
      return values;
    },
    [fetchRasterAccess, getRasterAccess, rasterLayers]
  );

  const handleFeatureClick = useCallback(
    async (e: maplibregl.MapLayerMouseEvent) => {
      e.originalEvent.stopPropagation();
      const map = e.target as maplibregl.Map;
      if (!map) return;

      // Limit query to style layers whose source belongs to our app
      const styleLayers = map.getStyle()?.layers || [];
      const uniqueLayers = styleLayers
        .filter((l: any) => l?.source && APP_SOURCE_IDS.has(l.source))
        .map((l: any) => l.id);

      const requestId = ++clickRequestIdRef.current;
      const features = uniqueLayers.length
        ? map.queryRenderedFeatures(e.point, { layers: uniqueLayers })
        : map.queryRenderedFeatures(e.point);
      const customFeatures = features.filter(
        (f) => f.source && APP_SOURCE_IDS.has(f.source)
      );

      const vectorInfos: PopupInfo["vector"] = [];
      const fidsByAsset = new Map<string, Set<string>>();

      if (customFeatures.length) {
        customFeatures.forEach((feature) => {
          const layerId = feature.layer?.id || "unknown";
          const layerSource = feature.layer?.source || "unknown";
          const properties = feature.properties || {};

          const thematicMatch = thematicLayers.find(
            (l) =>
              layerId.includes(l.name) ||
              (l.mapConfig?.id && (layerId.includes(l.mapConfig.id) || layerSource === l.mapConfig.id))
          );

          const vectorMatch = vectorLayers.find(
            (l) => l.assetId === layerSource || l.name === layerSource
          );

          const fidField = thematicMatch?.mapConfig?.join_field || "griidai_fid";
          const fidVal =
            properties?.griidai_fid ??
            properties?.fid ??
            properties?.id ??
            properties?.[fidField] ??
            feature.id;

          // 🔹 Ghost Click Prevention 🔹
          if (thematicMatch) {
            const valueField = thematicMatch.mapConfig?.column;

            vectorInfos.push({
              properties,
              layer: `${thematicMatch.name} (Thematic)`,
              assetId: thematicMatch.mapConfig?.asset_id,
              fid: fidVal,
              thematicValueField: valueField,
            });
          } else if (vectorMatch) {
            vectorInfos.push({
              properties,
              layer: vectorMatch.name,
              assetId: vectorMatch.assetId,
              fid: fidVal,
            });
          } else {
            vectorInfos.push({
              properties,
              layer: layerSource,
            });
          }

          const assetId = vectorMatch?.assetId || thematicMatch?.mapConfig?.asset_id;
          if (assetId && fidVal !== undefined && fidVal !== null) {
            if (!fidsByAsset.has(assetId)) fidsByAsset.set(assetId, new Set());
            fidsByAsset.get(assetId)!.add(String(fidVal));
          }
        });

        // Replace selection only for the assets touched by this click, unless
        // attribute-based selection is currently locked from the table.
        if (selectionMode !== "attribute_locked") {
          clearSelectionForAssets(fidsByAsset.keys());
          fidsByAsset.forEach((fids, assetId) => {
            dispatch(setSelectedFeatureFidsForAsset({ assetId, fids: Array.from(fids) }));
          });
        }
      }

      if (vectorInfos.length === 0 && rasterLayers.length === 0) {
        setPopupInfo(null);
        if (selectionMode !== "attribute_locked") {
          clearSelectionForAssets(popupInfoRef.current?.vector?.map((entry) => entry.assetId));
        }
        return;
      }

      const lng = e.lngLat.lng;
      const lat = e.lngLat.lat;

      // 🔹 Preliminary check: Is this click likely to hit any raster?
      // If we are clicking on empty space (no vector info), and no raster bbox contains the point, close popup immediately.
      let mayHitRaster = false;
      if (rasterLayers.length > 0) {
        const checks = await Promise.all(rasterLayers.map(async (l) => {
          const handle = l.assetId || l.name;
          let access = rasterAccessCacheRef.current[handle];
          if (!access) {
            access = await getRasterAccess(handle);
            if (access) rasterAccessCacheRef.current[handle] = access;
          }
          const meta = access?.metadata || l.metadata;
          const bbox = meta?.bounds_wgs84 || meta?.bbox;

          if (bbox) {
            const [minLng, minLat, maxLng, maxLat] = bbox;
            return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
          }
          return true; // Default to true if no metadata to be safe
        }));
        mayHitRaster = checks.some(c => c);
      }

      if (vectorInfos.length === 0 && !mayHitRaster) {
        setPopupInfo(null);
        if (selectionMode !== "attribute_locked") {
          clearSelectionForAssets(popupInfoRef.current?.vector?.map((entry) => entry.assetId));
        }
        return;
      }

      if (vectorInfos.length > 0 || mayHitRaster) {
        setPopupInfo({
          lng,
          lat,
          vector: vectorInfos,
          rasterValues: [],
          rasterValuesLoading: mayHitRaster,
        });
      }

      if (mayHitRaster) {
        const rasterValues = await fetchRasterValues(lng, lat);
        if (clickRequestIdRef.current !== requestId) return;
        const hits = rasterValues.filter((row) => row.hit);

        if (vectorInfos.length === 0 && hits.length === 0) {
          setPopupInfo(null);
          if (selectionMode !== "attribute_locked") {
            clearSelectionForAssets(popupInfoRef.current?.vector?.map((entry) => entry.assetId));
          }
          return;
        }

        setPopupInfo({
          lng,
          lat,
          vector: vectorInfos,
          rasterValues: hits,
          rasterValuesLoading: false,
        });
      }
    },
    [APP_SOURCE_IDS, clearSelectionForAssets, fetchRasterValues, rasterLayers, selectionMode, thematicLayers, vectorLayers]
  );

  const handleClosePopup = useCallback(() => {
    if (selectionMode !== "attribute_locked") {
      clearSelectionForAssets(popupInfoRef.current?.vector?.map((entry) => entry.assetId));
    }
    setPopupInfo(null);
  }, [clearSelectionForAssets, selectionMode]);

  useEffect(() => {
    popupInfoRef.current = popupInfo;
  }, [popupInfo]);

  useEffect(() => {
    if (popupInfoRef.current) {
      if (selectionMode !== "attribute_locked") {
        clearSelectionForAssets(popupInfoRef.current.vector?.map((entry) => entry.assetId));
      }
      setPopupInfo(null);
      return;
    }
  }, [clearSelectionForAssets, selectedLayers, selectionMode]);

  return { popupInfo, handleFeatureClick, handleClosePopup };
};
