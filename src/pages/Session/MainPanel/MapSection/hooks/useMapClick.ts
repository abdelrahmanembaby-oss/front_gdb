import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { selectSelectedLayers, selectVectorLayersMetadata, setSelectedFeatures } from "@/redux/slices/mapSlice";
import { useRasterTileAccess } from "@/hooks/useRasterTileAccess";
import maplibregl from "maplibre-gl";
import { extractBandValues } from "@/utils/mapUtils";
import type { PopupInfo, RasterValueRow } from "@/types/map.types";
import { LayerType } from "@/constants/layerTypes";

export const useMapClick = () => {
  const [popupInfo, setPopupInfo] = useState<PopupInfo | null>(null);
  const dispatch = useDispatch();

  const selectedLayers = useSelector(selectSelectedLayers);
  const vectorMetadataMap = useSelector(selectVectorLayersMetadata);
  const { id: sessionId } = useParams<{ id: string }>();
  const clickRequestIdRef = useRef(0);
  const popupInfoRef = useRef<PopupInfo | null>(null);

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


  const fetchRasterValues = useCallback(
    async (lng: number, lat: number): Promise<RasterValueRow[]> => {
      if (!rasterLayers.length) return [];
      const values = await Promise.all(
        rasterLayers.map(async (layer) => {
          const handle = layer.assetId || layer.name;
          const access = await getRasterAccess(handle);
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

          // Remove bidx to fetch all bands, but include algorithm if present
          const buildParams = () => {
            const p = new URLSearchParams({
              coord_crs: "EPSG:4326",
              api_key: access.token,
            });
            if (access.internalToken) {
              p.set("token", access.internalToken);
            }

            // Use the same backend-resolved metadata that RasterLayer uses for rendering.
            // This keeps point inspection consistent with logical raster views.
            const rasterMeta = access.metadata ?? layer.metadata;
            const def = rasterMeta?.definition;
            if (rasterMeta?.titiler_params) {
              const extra = new URLSearchParams(rasterMeta.titiler_params);
              extra.forEach((value, key) => p.append(key, value));
            } else if (def) {
              if (def.algorithm) p.set("algorithm", def.algorithm);
              if (def.algorithm_params) {
                p.set(
                  "algorithm_params",
                  typeof def.algorithm_params === "string"
                    ? def.algorithm_params
                    : JSON.stringify(def.algorithm_params)
                );
              }
              if (def.bidx) {
                if (Array.isArray(def.bidx)) {
                  def.bidx.forEach((b: number | string) => p.append("bidx", String(b)));
                } else {
                  p.set("bidx", String(def.bidx));
                }
              }
              if (def.unscale) p.set("unscale", "true");
            }
            return p;
          };
          const pointPath = `${lng},${lat}`;
          const buildUrl = () => {
            const url = `${baseUrl}/point/${encodeURIComponent(
              pointPath
            )}?${buildParams().toString()}`;
            return url;
          };
          try {
            const finalUrl = buildUrl();
            let res = await fetch(finalUrl);
            if (res.status === 401 || res.status === 403) {
              const refreshed = await fetchRasterAccess(handle);
              if (refreshed) {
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
    async (e: any) => {
      const map = e.target as maplibregl.Map;
      if (!map) return;

      const requestId = ++clickRequestIdRef.current;
      const features = map.queryRenderedFeatures(e.point);
      const customFeatures = features.filter(
        (f) => f.source && APP_SOURCE_IDS.has(f.source)
      );

      const vectorInfos: PopupInfo["vector"] = [];
      const featureList: GeoJSON.Feature[] = [];

      if (customFeatures.length) {
        customFeatures.forEach((feature) => {
          const layerId = feature.layer?.id || "unknown";
          const layerSource = feature.layer?.source || "unknown";
          const properties = feature.properties || {};

          // Build a plain, serializable GeoJSON feature (avoid MapLibre layer objects)
          const geojsonFeature = {
            type: "Feature",
            geometry: feature.geometry,
            properties: { ...properties },
          };

          if (geojsonFeature.geometry) {
            featureList.push(geojsonFeature);
          }

          const thematicMatch = thematicLayers.find(
            (l) =>
              layerId.includes(l.name) ||
              (l.mapConfig?.id && (layerId.includes(l.mapConfig.id) || layerSource === l.mapConfig.id))
          );

          const vectorMatch = vectorLayers.find(
            (l) => l.assetId === layerSource || l.name === layerSource
          );

          // 🔹 Ghost Click Prevention 🔹
          // Discovery: Logical flags can be at the root or inside the first layer
          const rawMetadata: any = vectorMatch?.assetId ? vectorMetadataMap[vectorMatch.assetId] : null;
          const layerMetadata = Array.isArray(rawMetadata) ? rawMetadata[0] : rawMetadata;
          
          const isLogical = !!(rawMetadata?.is_logical || layerMetadata?.is_logical);

          if (isLogical) {
            const state = map.getFeatureState({
              source: feature.source,
              sourceLayer: feature.sourceLayer,
              id: feature.id
            });
            // _isVisible is injected by useLogicalLayerData for features that pass the filter.
            // Block clicks on invisible features or features not yet loaded.
            if (state._isVisible !== true) return;
          }

          if (thematicMatch) {
            const valueField =
              thematicMatch.mapConfig?.column || Object.keys(properties)[0];
            const value = properties[valueField];

            vectorInfos.push({
              properties: {
                Layer: thematicMatch.name,
                Value: value ?? "N/A",
                Field: valueField,
                ...properties,
              },
              layer: `${thematicMatch.name} (Thematic)`,
            });
          } else if (vectorMatch) {
            vectorInfos.push({
              properties,
              layer: vectorMatch.name,
            });
          } else {
            vectorInfos.push({
              properties,
              layer: layerSource,
            });
          }
        });

        dispatch(setSelectedFeatures({
          type: "FeatureCollection",
          features: featureList,
        }));
      } else {
        dispatch(setSelectedFeatures(null));
      }

      if (vectorInfos.length === 0 && rasterLayers.length === 0) {
        setPopupInfo(null);
        dispatch(setSelectedFeatures(null));
        return;
      }

      const lng = e.lngLat.lng;
      const lat = e.lngLat.lat;

      // 🔹 Preliminary check: Is this click likely to hit any raster?
      // If we are clicking on empty space (no vector info), and no raster bbox contains the point, close popup immediately.
      let mayHitRaster = false;
      if (rasterLayers.length > 0) {
        const checks = await Promise.all(rasterLayers.map(async (l) => {
          const access = await getRasterAccess(l.assetId || l.name);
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
        dispatch(setSelectedFeatures(null));
        return;
      }

      if (vectorInfos.length > 0) {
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
          dispatch(setSelectedFeatures(null));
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
    [APP_SOURCE_IDS, fetchRasterValues, rasterLayers, thematicLayers, vectorLayers, vectorMetadataMap]
  );

  const handleClosePopup = useCallback(() => {
    setPopupInfo(null);
    dispatch(setSelectedFeatures(null));
  }, [dispatch]);

  useEffect(() => {
    popupInfoRef.current = popupInfo;
  }, [popupInfo]);

  useEffect(() => {
    if (popupInfoRef.current) {
      setPopupInfo(null);
      dispatch(setSelectedFeatures(null));
      return;
    }
    if (selectedLayers.length === 0) {
      dispatch(setSelectedFeatures(null));
    }
  }, [dispatch, selectedLayers]);

  return { popupInfo, handleFeatureClick, handleClosePopup };
};
