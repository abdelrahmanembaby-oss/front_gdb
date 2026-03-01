import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { selectSelectedLayers, selectVectorLayersMetadata } from "@/redux/slices/mapSlice";
import { useRasterTileAccess } from "@/hooks/useRasterTileAccess";
import maplibregl from "maplibre-gl";
import { extractBandValues } from "@/utils/mapUtils";
import type { PopupInfo, RasterValueRow } from "@/types/map.types";
import { LayerType } from "@/constants/layerTypes";

export const useMapClick = () => {
  const [popupInfo, setPopupInfo] = useState<PopupInfo | null>(null);
  const [selectedFeatures, setSelectedFeatures] =
    useState<GeoJSON.FeatureCollection | null>(null);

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
          
          const isExternal = !!access.metadata?.is_external;
          const baseUrl = isExternal 
            ? (access.tileBaseUrl || "").replace(/\/tiles\/WebMercatorQuad$/, "").replace(/\/$/, "")
            : (access.internalTileUrl || "").replace(/\/$/, "");

          if (!baseUrl) {
            console.error("No base URL found for raster layer", { access });
            return { name: layer.name, bands: [], hit: false };
          }

          // Remove bidx to fetch all bands, but include expression if present
          const buildParams = (token: string) => {
            const p = new URLSearchParams({
              coord_crs: "EPSG:4326",
            });
            
            if (isExternal) {
              p.set("api_key", access.token);
            } else {
              p.set("token", token);
            }

            if (layer.metadata?.expression) {
              p.set("expression", layer.metadata.expression);
            }
            return p;
          };
          const pointPath = `${lng},${lat}`;
          const buildUrl = (token: string) => {
            const pathPrefix = isExternal ? "" : "/cog";
            const url = `${baseUrl}${pathPrefix}/point/${encodeURIComponent(
              pointPath
            )}?${buildParams(token).toString()}`;
            console.debug("Built raster point URL", { url, isExternal });
            return url;
          };
          try {
            const finalUrl = buildUrl(access.internalToken);
            let res = await fetch(finalUrl);
            if (res.status === 401 || res.status === 403) {
              const refreshed = await fetchRasterAccess(handle);
              if (refreshed) {
                res = await fetch(buildUrl(refreshed.internalToken));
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

          // Use toJSON() if available to get a clean GeoJSON feature
          const geojsonFeature = typeof feature.toJSON === 'function' ? feature.toJSON() : {
            type: "Feature",
            geometry: feature.geometry,
            properties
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
          
          // Check for logical flag at root OR in the layer object
          const isLogical = !!(rawMetadata?.is_logical || layerMetadata?.is_logical);
          const rawFilter = rawMetadata?.maplibre_filter || layerMetadata?.maplibre_filter;

          if (isLogical && rawFilter) {
            const state = map.getFeatureState({
              source: feature.source,
              sourceLayer: feature.sourceLayer,
              id: feature.id
            });

            // Recursive evaluator for maplibre_filter (INCLUSION condition: true = in view).
            // Handles ["all",...], ["any",...], and binary comparison operators.
            // Returns true (show), false (block), or null (unknown = state not yet injected → block).
            const evalFilter = (expr: any): boolean | null => {
              if (!Array.isArray(expr)) return null;
              const [op, ...args] = expr;

              if (op === "all") {
                const results = args.map(evalFilter);
                if (results.some((r) => r === false)) return false;
                if (results.some((r) => r === null)) return null;
                return true;
              }
              if (op === "any") {
                const results = args.map(evalFilter);
                if (results.some((r) => r === true)) return true;
                if (results.some((r) => r === null)) return null;
                return false;
              }

              if (args.length === 2) {
                const [getter, val] = args;
                if (!Array.isArray(getter)) return null;

                let actualVal: any;
                if (getter[0] === "feature-state") {
                  actualVal = state[getter[1]];
                  if (actualVal === undefined || actualVal === null) return null; // not yet injected
                } else if (getter[0] === "get") {
                  actualVal = properties[getter[1]];
                  if (actualVal === undefined || actualVal === null) return false;
                } else {
                  return null;
                }

                const numActual = typeof actualVal === "number" ? actualVal : Number(actualVal);
                const numTarget = typeof val === "number" ? val : Number(val);
                if (op === "==") return actualVal == val;
                if (op === "!=") return actualVal != val;
                if (op === ">") return numActual > numTarget;
                if (op === "<") return numActual < numTarget;
                if (op === ">=") return numActual >= numTarget;
                if (op === "<=") return numActual <= numTarget;
              }
              return null;
            };

            // result !== true means either feature is invisible or state not yet loaded — block click
            if (evalFilter(rawFilter) !== true) return;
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

        setSelectedFeatures({
          type: "FeatureCollection",
          features: featureList,
        });
      } else {
        setSelectedFeatures(null);
      }

      if (vectorInfos.length === 0 && rasterLayers.length === 0) {
        setPopupInfo(null);
        setSelectedFeatures(null);
        return;
      }

      const lng = e.lngLat.lng;
      const lat = e.lngLat.lat;

      if (vectorInfos.length > 0) {
        setPopupInfo({
          lng,
          lat,
          vector: vectorInfos,
          rasterValues: [],
          rasterValuesLoading: rasterLayers.length > 0,
        });
      }

      if (rasterLayers.length) {
        const rasterValues = await fetchRasterValues(lng, lat);
        if (clickRequestIdRef.current !== requestId) return;
        const hits = rasterValues.filter((row) => row.hit);

        if (vectorInfos.length === 0 && hits.length === 0) {
          setPopupInfo(null);
          setSelectedFeatures(null);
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
    setSelectedFeatures(null);
  }, []);

  useEffect(() => {
    popupInfoRef.current = popupInfo;
  }, [popupInfo]);

  useEffect(() => {
    if (popupInfoRef.current) {
      setPopupInfo(null);
    }
    setSelectedFeatures(null);
  }, [selectedLayers]);

  return { popupInfo, selectedFeatures, handleFeatureClick, handleClosePopup };
};
