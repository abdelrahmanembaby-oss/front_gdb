import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { selectSelectedLayers } from "@/redux/slices/mapSlice";
import { useRasterTileAccess } from "@/hooks/useRasterTileAccess";
import maplibregl from "maplibre-gl";
import { extractBandValues } from "@/utils/mapUtils";
import type { PopupInfo, RasterValueRow } from "@/types/map.types";

export const useMapClick = () => {
  const [popupInfo, setPopupInfo] = useState<PopupInfo | null>(null);
  const [selectedFeature, setSelectedFeature] =
    useState<GeoJSON.Feature | null>(null);

  const selectedLayers = useSelector(selectSelectedLayers);
  const { id: sessionId } = useParams<{ id: string }>();
  const clickRequestIdRef = useRef(0);
  const popupInfoRef = useRef<PopupInfo | null>(null);

  const { fetchRasterAccess, getRasterAccess } = useRasterTileAccess(sessionId);

  const thematicLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === "thematic"),
    [selectedLayers]
  );

  const vectorLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === "vector"),
    [selectedLayers]
  );

  const rasterLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === "raster"),
    [selectedLayers]
  );

  const APP_SOURCE_IDS = useMemo(() => new Set<string>([
    ...vectorLayers.map((l) => l.name),
    ...thematicLayers.map((l) => l.mapConfig?.id).filter(Boolean) as string[],
    ...rasterLayers.map(
      (l) => `cog_source_${l.name.replace(/[^a-zA-Z0-9_-]/g, "_")}`
    ),
  ]), [vectorLayers, thematicLayers, rasterLayers]);


  const fetchRasterValues = useCallback(
    async (lng: number, lat: number): Promise<RasterValueRow[]> => {
      if (!rasterLayers.length) return [];
      const values = await Promise.all(
        rasterLayers.map(async (layer) => {
          const access = await getRasterAccess(layer.name);
          if (!access) {
            return { name: layer.name, bands: [], hit: false };
          }
          const baseUrl = access.tileBaseUrl.replace(/\/$/, "");
          // Remove bidx to fetch all bands
          const buildParams = (token: string) =>
            new URLSearchParams({
              token,
              coord_crs: "EPSG:4326",
            });
          const pointPath = `${lng},${lat}`;
          const buildUrl = (token: string) =>
            `${baseUrl}/cog/point/${encodeURIComponent(
              pointPath
            )}?${buildParams(token).toString()}`;
          try {
            let res = await fetch(buildUrl(access.token));
            if (res.status === 401 || res.status === 403) {
              const refreshed = await fetchRasterAccess(layer.name);
              if (refreshed) {
                res = await fetch(buildUrl(refreshed.token));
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

      let vectorInfo: PopupInfo["vector"] | undefined;

      if (customFeatures.length) {
        const feature = customFeatures[0];
        const layerId = feature.layer?.id || "unknown";
        const layerSource = feature.layer?.source || "unknown";
        const properties = feature.properties || {};

        if (feature.geometry) {
          setSelectedFeature({
            type: "Feature",
            geometry: feature.geometry as any,
            properties,
          });
        } else {
          setSelectedFeature(null);
        }

        const thematicMatch = thematicLayers.find(
          (l) =>
            layerId.includes(l.name) ||
            (l.mapConfig?.id && layerId.includes(l.mapConfig.id))
        );

        if (thematicMatch) {
          const valueField =
            thematicMatch.mapConfig?.column || Object.keys(properties)[0];
          const value = properties[valueField];

          vectorInfo = {
            properties: {
              Layer: thematicMatch.name,
              Value: value ?? "N/A",
              Field: valueField,
              ...properties,
            },
            layer: `${thematicMatch.name} (Thematic)`,
          };
        } else {
          vectorInfo = {
            properties,
            layer: layerSource,
          };
        }
      } else {
        setSelectedFeature(null);
      }

      if (!vectorInfo && rasterLayers.length === 0) {
        setPopupInfo(null);
        setSelectedFeature(null);
        return;
      }

      const lng = e.lngLat.lng;
      const lat = e.lngLat.lat;

      if (vectorInfo) {
        setPopupInfo({
          lng,
          lat,
          vector: vectorInfo,
          rasterValues: [],
          rasterValuesLoading: rasterLayers.length > 0,
        });
      }

      if (rasterLayers.length) {
        const rasterValues = await fetchRasterValues(lng, lat);
        if (clickRequestIdRef.current !== requestId) return;
        const hits = rasterValues.filter((row) => row.hit);

        if (!vectorInfo && hits.length === 0) {
          setPopupInfo(null);
          setSelectedFeature(null);
          return;
        }

        setPopupInfo({
          lng,
          lat,
          vector: vectorInfo,
          rasterValues: hits,
          rasterValuesLoading: false,
        });
      }
    },
    [APP_SOURCE_IDS, fetchRasterValues, rasterLayers, thematicLayers]
  );

  const handleClosePopup = useCallback(() => {
    setPopupInfo(null);
    setSelectedFeature(null);
  }, []);

  useEffect(() => {
    popupInfoRef.current = popupInfo;
  }, [popupInfo]);

  useEffect(() => {
    if (popupInfoRef.current) {
      setPopupInfo(null);
    }
    setSelectedFeature(null);
  }, [selectedLayers]);

  return { popupInfo, selectedFeature, handleFeatureClick, handleClosePopup };
};
