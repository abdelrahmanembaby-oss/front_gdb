import api from "@/axios/Axios";
import {
  selectLayerProgress,
  selectSelectedLayers,
  setIsExpanded,
  setSelectedLayers,
} from "@/redux/slices/mapSlice";
import { Map as ReactMap, NavigationControl } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import BasemapToggle from "./BasemapToggle";
import LayerProgressPill from "./LayerProgressPill";
import RasterLayers from "./Layers/RasterLayers/RasterLayers";
import ThematicLayers from "./Layers/ThematicLayers/ThematicLayers";
import VectorLayers from "./Layers/VectorLayers/VectorLayers";
import Legend from "./Legend";
import Popup from "./Popup";

interface MapDrawerProps {
  isExpanded: boolean;
}

const USER_LOCATION_ZOOM = 9;
const USER_LOCATION_ANIMATION_MS = 250;

interface RasterValueRow {
  name: string;
  value: number | null;
}

interface PopupInfo {
  lng: number;
  lat: number;
  vector?: {
    properties: Record<string, any>;
    layer?: string;
  };
  rasterValues?: RasterValueRow[];
  rasterValuesLoading?: boolean;
}

interface RasterAccess {
  token: string;
  tileBaseUrl: string;
}

const parseNumberValue = (value: unknown): number | null => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const extractBand1Value = (payload: any): number | null => {
  if (!payload || typeof payload !== "object") return null;

  if ("band_1" in payload) return parseNumberValue(payload.band_1);
  if ("band1" in payload) return parseNumberValue(payload.band1);
  if ("b1" in payload) return parseNumberValue(payload.b1);
  if ("value" in payload) return parseNumberValue(payload.value);
  if ("values" in payload && payload.values && typeof payload.values === "object") {
    const values = payload.values as Record<string, unknown> | unknown[];
    if (Array.isArray(values)) {
      if (values.length === 0) return null;
      const first = values[0];
      if (first && typeof first === "object") {
        if ("value" in first) return parseNumberValue((first as any).value);
        if (Array.isArray((first as any).values) && (first as any).values.length > 0) {
          return parseNumberValue((first as any).values[0]);
        }
      }
      return parseNumberValue(first);
    }

    const preferredKeys = ["1", "band_1", "band1", "b1"];
    for (const key of preferredKeys) {
      if (key in values) return parseNumberValue(values[key]);
    }

    const first = Object.values(values)[0];
    return parseNumberValue(first);
  }

  if (Array.isArray(payload.features) && payload.features.length > 0) {
    return extractBand1Value(payload.features[0]?.properties);
  }

  if (payload.properties && typeof payload.properties === "object") {
    return extractBand1Value(payload.properties);
  }

  for (const value of Object.values(payload)) {
    const parsed = parseNumberValue(value);
    if (parsed !== null) return parsed;
  }

  return null;
};

const MapDrawer = React.memo<MapDrawerProps>(({ isExpanded }) => {
  const [popupInfo, setPopupInfo] = useState<PopupInfo | null>(null);
  const dispatch = useDispatch();
  const selectedLayers = useSelector(selectSelectedLayers);
  const layerProgress = useSelector(selectLayerProgress);
  const { id: sessionId } = useParams<{ id: string }>();
  const didRequestLocationRef = useRef(false);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const clickRequestIdRef = useRef(0);
  const popupInfoRef = useRef<PopupInfo | null>(null);
  const queryClient = useQueryClient();

  const thematicLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === "thematic"),
    [selectedLayers]
  );
  const rasterLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === "raster"),
    [selectedLayers]
  );

  // Initialize PMTiles protocol
  useEffect(() => {
    const protocol = new Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
    return () => {
      maplibregl.removeProtocol("pmtiles");
    };
  }, []);

  useEffect(() => {
    dispatch(setSelectedLayers([]));
    dispatch(setIsExpanded(false));
  }, [sessionId, dispatch]);

  const getRasterAccess = useCallback(
    async (filename: string): Promise<RasterAccess | null> => {
      if (!sessionId) return null;
      const cached = queryClient.getQueryData<RasterAccess>([
        "raster",
        filename,
        sessionId,
      ]);
      if (cached) return cached;

      try {
        const res = await api.get("/visualizations/tiles/access", {
          params: { filename, session_id: sessionId, type: "cog" },
        });
        const access = {
          token: res.data.token as string,
          tileBaseUrl: res.data.tile_base_url as string,
        };
        queryClient.setQueryData(["raster", filename, sessionId], access);
        return access;
      } catch (err) {
        return null;
      }
    },
    [queryClient, sessionId]
  );

  const fetchRasterValues = useCallback(
    async (lng: number, lat: number): Promise<RasterValueRow[]> => {
      if (!rasterLayers.length) return [];
      const values = await Promise.all(
        rasterLayers.map(async (layer) => {
          const access = await getRasterAccess(layer.name);
          if (!access) {
            return { name: layer.name, value: null };
          }
          const baseUrl = access.tileBaseUrl.replace(/\/$/, "");
          const params = new URLSearchParams({
            token: access.token,
            coord_crs: "EPSG:4326",
            bidx: "1",
          });
          try {
            const pointPath = `${lng},${lat}`;
            const res = await fetch(
              `${baseUrl}/cog/point/${encodeURIComponent(pointPath)}?${params.toString()}`
            );
            if (!res.ok) {
              return { name: layer.name, value: null };
            }
            const payload = await res.json();
            const value = extractBand1Value(payload);
            console.debug("Raster point payload", {
              layer: layer.name,
              status: res.status,
              payload,
              parsedValue: value,
            });
            return {
              name: layer.name,
              value,
            };
          } catch (err) {
            console.debug("Raster point fetch failed", {
              layer: layer.name,
              error: err,
            });
            return { name: layer.name, value: null };
          }
        })
      );
      return values;
    },
    [getRasterAccess, rasterLayers]
  );

  const handleFeatureClick = useCallback(async (e: any) => {
    const map = e.target as maplibregl.Map;
    if (!map) return;

    const requestId = ++clickRequestIdRef.current;

    // Query all visible features at the clicked point
    const features = map.queryRenderedFeatures(e.point);

    // Filter out basemap features - only show popups for our custom layers
    const customFeatures = features.filter((feature) => {
      const source = feature.source;
      const layerType = feature.layer?.type;
      // Exclude basemap sources (Carto and Esri basemaps)
      return (
        source &&
        !source.startsWith("carto") &&
        source !== "esri-world-imagery" &&
        layerType !== "raster"
      );
    });

    let vectorInfo: PopupInfo["vector"] | undefined;
    if (customFeatures.length) {
      // Pick the topmost feature
      const feature = customFeatures[0];
      const layerId = feature.layer?.id || "unknown";
      const layerSource = feature.layer?.source || "unknown";

      const properties = feature.properties || {};

      // Detect if it's a thematic (choropleth) layer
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

    }

    if (!vectorInfo && rasterLayers.length === 0) {
      setPopupInfo(null);
      return;
    }

    const lng = e.lngLat.lng;
    const lat = e.lngLat.lat;

    const pendingRasterValues = rasterLayers.map((layer) => ({
      name: layer.name,
      value: null,
    }));

    setPopupInfo({
      lng,
      lat,
      vector: vectorInfo,
      rasterValues: rasterLayers.length ? pendingRasterValues : [],
      rasterValuesLoading: rasterLayers.length > 0,
    });

    if (rasterLayers.length) {
      const rasterValues = await fetchRasterValues(lng, lat);
      if (clickRequestIdRef.current !== requestId) return;
      setPopupInfo({
        lng,
        lat,
        vector: vectorInfo,
        rasterValues,
        rasterValuesLoading: false,
      });
    }
  }, [fetchRasterValues, rasterLayers, thematicLayers]);

  const requestUserLocation = useCallback((map: maplibregl.Map) => {
    if (didRequestLocationRef.current) return;
    didRequestLocationRef.current = true;

    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        map.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: USER_LOCATION_ZOOM,
          duration: USER_LOCATION_ANIMATION_MS,
        });
      },
      (error) => {
        console.warn("Unable to get user location:", error);
      }
    );
  }, []);

  const handleMapLoad = useCallback((event: { target: maplibregl.Map }) => {
    mapRef.current = event.target;
    if (isExpanded) {
      requestUserLocation(event.target);
    }
  }, [isExpanded, requestUserLocation]);

  useEffect(() => {
    if (isExpanded && mapRef.current) {
      requestUserLocation(mapRef.current);
    }
  }, [isExpanded, requestUserLocation]);

  useEffect(() => {
    popupInfoRef.current = popupInfo;
  }, [popupInfo]);

  useEffect(() => {
    if (popupInfoRef.current) {
      setPopupInfo(null);
    }
  }, [selectedLayers]);

  const handleClosePopup = useCallback(() => {
    setPopupInfo(null);
  }, []);

  return (
    <div className="relative w-full h-full">
      {isExpanded && <LayerProgressPill layerProgress={layerProgress} />}

      <ReactMap
        initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        onClick={handleFeatureClick}
        onLoad={handleMapLoad}
      >
        <NavigationControl position="top-right" />
        <BasemapToggle />
        <ThematicLayers />
        <VectorLayers />
        <RasterLayers />
        <Popup popupInfo={popupInfo} onClose={handleClosePopup} />
      </ReactMap>

      <Legend />
    </div>
  );
});

MapDrawer.displayName = "MapDrawer";

export default MapDrawer;
