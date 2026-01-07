import { config } from "@/config/config";
import { useRasterTileAccess } from "@/hooks/useRasterTileAccess";
import {
  clearZoomRequest,
  selectLayerProgress,
  selectSelectedLayers,
  selectZoomRequest,
  setIsExpanded,
  setSelectedLayers,
} from "@/redux/slices/mapSlice";
import { Layer, Map as ReactMap, NavigationControl, Source } from "@vis.gl/react-maplibre";
import {
  isMapboxURL,
  transformMapboxUrl,
  transformMapboxStyle,
} from "maplibregl-mapbox-request-transformer";
import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import BasemapToggle from "./BasemapToggle";
import LayerProgressPill from "./LayerProgressPill";
import RasterLayers from "./Layers/RasterLayers/RasterLayers";
import ThematicLayers from "./Layers/ThematicLayers/ThematicLayers";
import VectorLayers from "./Layers/VectorLayers/VectorLayers";
import Legend from "./Legend";
import Popup from "./Popup";

const customStyleTransformer = (style: any) => {
  if (!style) return style;
  let transformedStyle = transformMapboxStyle(style);
  if (transformedStyle.projection && transformedStyle.projection.name && !transformedStyle.projection.type) {
    transformedStyle.projection.type = transformedStyle.projection.name;
  }
  const mapboxSpecificProps = ["created", "modified", "owner", "visibility", "protected", "draft", "id"];
  mapboxSpecificProps.forEach((prop) => {
    if (prop in transformedStyle) delete transformedStyle[prop];
  });
  return transformedStyle;
};

interface MapDrawerProps {
  isExpanded: boolean;
}

const USER_LOCATION_ZOOM = 9;
const USER_LOCATION_ANIMATION_MS = 250;
const SELECTED_FEATURE_COLOR = "#ffb200";

interface RasterValueRow {
  name: string;
  value: number | null;
  hit: boolean;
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
  const [mapReady, setMapReady] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<GeoJSON.Feature | null>(
    null
  );
  const dispatch = useDispatch();
  const selectedLayers = useSelector(selectSelectedLayers);
  const layerProgress = useSelector(selectLayerProgress);
  const zoomRequest = useSelector(selectZoomRequest);
  const { id: sessionId } = useParams<{ id: string }>();
  const didRequestLocationRef = useRef(false);
  const userLocationRef = useRef<{ lng: number; lat: number } | null>(null);
  const hasFlownToUserLocationRef = useRef(false);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const clickRequestIdRef = useRef(0);
  const popupInfoRef = useRef<PopupInfo | null>(null);
  const { fetchRasterAccess, getRasterAccess } = useRasterTileAccess(sessionId);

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

  const fetchRasterValues = useCallback(
    async (lng: number, lat: number): Promise<RasterValueRow[]> => {
      if (!rasterLayers.length) return [];
      const values = await Promise.all(
        rasterLayers.map(async (layer) => {
          const access = await getRasterAccess(layer.name);
          if (!access) {
            return { name: layer.name, value: null, hit: false };
          }
          const baseUrl = access.tileBaseUrl.replace(/\/$/, "");
          const buildParams = (token: string) =>
            new URLSearchParams({
              token,
              coord_crs: "EPSG:4326",
              bidx: "1",
            });
          const pointPath = `${lng},${lat}`;
          const buildUrl = (token: string) =>
            `${baseUrl}/cog/point/${encodeURIComponent(pointPath)}?${buildParams(token).toString()}`;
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
              return { name: layer.name, value: null, hit: false };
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
              hit: true,
            };
          } catch (err) {
            console.debug("Raster point fetch failed", {
              layer: layer.name,
              error: err,
            });
            return { name: layer.name, value: null, hit: false };
          }
        })
      );
      return values;
    },
    [fetchRasterAccess, getRasterAccess, rasterLayers]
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
      if (feature.geometry) {
        setSelectedFeature({
          type: "Feature",
          geometry: feature.geometry,
          properties,
        });
      } else {
        setSelectedFeature(null);
      }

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
  }, [fetchRasterValues, rasterLayers, thematicLayers]);

  useEffect(() => {
    if (didRequestLocationRef.current) return;
    didRequestLocationRef.current = true;

    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userLocationRef.current = {
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
        };
        
        if (
          mapRef.current &&
          isExpanded &&
          !hasFlownToUserLocationRef.current
        ) {
          mapRef.current.flyTo({
            center: [pos.coords.longitude, pos.coords.latitude],
            zoom: USER_LOCATION_ZOOM,
            duration: USER_LOCATION_ANIMATION_MS,
          });
          hasFlownToUserLocationRef.current = true;
        }
      },
      (error) => {
        console.warn("Unable to get user location:", error);
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const attemptFlyToUserLocation = useCallback(() => {
    if (
      !mapRef.current ||
      !userLocationRef.current ||
      !isExpanded ||
      hasFlownToUserLocationRef.current
    ) {
      return;
    }

    mapRef.current.flyTo({
      center: [userLocationRef.current.lng, userLocationRef.current.lat],
      zoom: USER_LOCATION_ZOOM,
      duration: USER_LOCATION_ANIMATION_MS,
    });
    hasFlownToUserLocationRef.current = true;
  }, [isExpanded]);

  const transformRequest = useCallback(
    (url: string, resourceType?: string) => {
      if (isMapboxURL(url) && config.mapboxApiKey) {
        const transformed =
          transformMapboxUrl(url, resourceType ?? "", config.mapboxApiKey) ??
          ({ url } as { url: string });
        const transformedUrl = transformed.url ?? url;

        if (transformedUrl.includes("/fonts/v1/")) {
          try {
            const parsed = new URL(transformedUrl);
            const segments = parsed.pathname.split("/");
            if (segments.length >= 6) {
              const fontStackIndex = 4; // /fonts/v1/{user}/{fontstack}/{range}
              const rawFontStack = segments[fontStackIndex];
              const decoded = decodeURIComponent(rawFontStack);
              segments[fontStackIndex] = encodeURIComponent(decoded);
              parsed.pathname = segments.join("/");
              return { ...transformed, url: parsed.toString() };
            }
          } catch (err) {
            return transformed;
          }
        }

        return transformed;
      }
      return { url };
    },
    []
  );

  const handleMapLoad = useCallback((event: { target: maplibregl.Map }) => {
    mapRef.current = event.target;
    setMapReady(true);
    if (isExpanded) {
      attemptFlyToUserLocation();
    }
  }, [isExpanded, attemptFlyToUserLocation]);

  useEffect(() => {
    if (isExpanded && mapRef.current) {
      attemptFlyToUserLocation();
    }
  }, [isExpanded, attemptFlyToUserLocation]);

  useEffect(() => {
    popupInfoRef.current = popupInfo;
  }, [popupInfo]);

  useEffect(() => {
    if (popupInfoRef.current) {
      setPopupInfo(null);
    }
    setSelectedFeature(null);
  }, [selectedLayers]);

  useEffect(() => {
    if (!zoomRequest || !mapRef.current || !mapReady) return;
    const map = mapRef.current;
    const requestId = zoomRequest.id;

    const finish = () => {
      dispatch(clearZoomRequest(requestId));
    };

    const fitBounds = (bounds: maplibregl.LngLatBoundsLike) => {
      map.fitBounds(bounds, { padding: 40, duration: 500 });
    };

    if (zoomRequest.layerType === "thematic") {
      if (zoomRequest.bounds) {
        fitBounds(zoomRequest.bounds);
      }
      finish();
      return;
    }

    if (zoomRequest.layerType === "raster" && zoomRequest.name) {
      (async () => {
        const access = await getRasterAccess(zoomRequest.name);
        if (!access) {
          finish();
          return;
        }
        const baseUrl = access.tileBaseUrl.replace(/\/$/, "");
        const buildUrl = (token: string) =>
          `${baseUrl}/cog/info.geojson?${new URLSearchParams({
            token,
            crs: "EPSG:4326",
          }).toString()}`;
        let res = await fetch(buildUrl(access.token));
        if ((res.status === 401 || res.status === 403) && zoomRequest.name) {
          const refreshed = await fetchRasterAccess(zoomRequest.name);
          if (refreshed) {
            res = await fetch(buildUrl(refreshed.token));
          }
        }
        if (!res.ok) {
          finish();
          return;
        }
        const payload = await res.json();
        const bbox = payload?.bbox ?? payload?.properties?.bounds;
        if (Array.isArray(bbox) && bbox.length === 4) {
          fitBounds([
            [bbox[0], bbox[1]],
            [bbox[2], bbox[3]],
          ]);
        }
        finish();
      })();
      return;
    }

    if (zoomRequest.layerType === "vector" && zoomRequest.name) {
      const sourceId = zoomRequest.name;
      let attempts = 0;
      const maxAttempts = 12;

      const tryFit = () => {
        const src: any = map.getSource(sourceId);
        const bounds = src?.tileBounds?.bounds ?? src?.tileBounds;
        if (bounds) {
          if (typeof bounds.toArray === "function") {
            fitBounds(bounds.toArray());
          } else if (Array.isArray(bounds) && bounds.length === 4) {
            fitBounds([
              [bounds[0], bounds[1]],
              [bounds[2], bounds[3]],
            ]);
          }
          finish();
          return;
        }

        attempts += 1;
        if (attempts > maxAttempts) {
          finish();
          return;
        }
        setTimeout(tryFit, 250);
      };

      tryFit();
    }
  }, [dispatch, fetchRasterAccess, getRasterAccess, mapReady, zoomRequest]);

  const handleClosePopup = useCallback(() => {
    setPopupInfo(null);
    setSelectedFeature(null);
  }, []);

  return (
    <div className="relative w-full h-full">
      {isExpanded && <LayerProgressPill layerProgress={layerProgress} />}

      <ReactMap
        initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="mapbox://styles/mapbox/light-v11"
        onClick={handleFeatureClick}
        onLoad={handleMapLoad}
        transformRequest={transformRequest}
        mapOptions={{ validateStyle: false, transformStyle: customStyleTransformer }}
      >
        <NavigationControl position="top-right" />
        <BasemapToggle />
        <ThematicLayers />
        <VectorLayers />
        {selectedFeature && (
          <Source
            id="selected-feature-source"
            type="geojson"
            data={selectedFeature}
          >
            <Layer
              id="selected-feature-fill"
              type="fill"
              filter={["==", "$type", "Polygon"]}
              paint={{
                "fill-color": SELECTED_FEATURE_COLOR,
                "fill-opacity": 0.18,
                "fill-outline-color": SELECTED_FEATURE_COLOR,
              }}
            />
            <Layer
              id="selected-feature-line"
              type="line"
              filter={["==", "$type", "LineString"]}
              paint={{
                "line-color": SELECTED_FEATURE_COLOR,
                "line-width": 3,
              }}
            />
            <Layer
              id="selected-feature-point"
              type="circle"
              filter={["==", "$type", "Point"]}
              paint={{
                "circle-color": SELECTED_FEATURE_COLOR,
                "circle-radius": 7,
                "circle-stroke-width": 2,
                "circle-stroke-color": "#ffffff",
              }}
            />
          </Source>
        )}
        <RasterLayers />
        <Popup popupInfo={popupInfo} onClose={handleClosePopup} />
      </ReactMap>

      <Legend />
    </div>
  );
});

MapDrawer.displayName = "MapDrawer";

export default MapDrawer;
