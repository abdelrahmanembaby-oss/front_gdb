import { useQueries, useQueryClient } from "@tanstack/react-query";
import parseGeoraster from "georaster";
import GeoRasterLayerForLeaflet from "georaster-layer-for-leaflet";
import L from "leaflet";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  GeoJSON,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useSSE } from "../../../../hooks/useSSE";
import {
  selectSelectedLayers,
  selectTargetLayerForFit,
} from "../../../../redux/slices/mapSlice";
import { LAYER_Z_INDICES, mapColorPalette } from "../../../../utils/data";
import LayerProgressPill from "./LayerProgressPill";
import Legend from "./Legend";
import Loading from "./Loading";

const rasterExtensions = [
  ".tif",
  ".tiff",
  ".jp2",
  ".grb",
  ".grb2",
  ".img",
  ".zarr",
];

const getColorForLayer = (index: number) =>
  mapColorPalette[index % mapColorPalette.length];

interface MapDrawerProps {
  isExpanded: boolean;
}

interface LayerProgress {
  [filename: string]: {
    isProcessing: boolean;
    progress: number | null;
    message: string;
  };
}

// GeoRaster Layer Component
interface GeoRasterLayerProps {
  url: string;
  onError?: (error: string) => void;
}

const GeoRasterLayer: React.FC<GeoRasterLayerProps> = ({ url, onError }) => {
  const map = useMap();
  const layerRef = useRef<any>(null);

  useEffect(() => {
    const loadGeoRaster = async () => {
      try {
        const georaster = await parseGeoraster(url);

        const layer = new GeoRasterLayerForLeaflet({
          attribution: "GeoRaster",
          georaster,
          opacity: 0.7,
          resolution: 256,
          debugLevel: 0,
        });

        if (layerRef.current) {
          map.removeLayer(layerRef.current);
        }

        layerRef.current = layer;
        map.addLayer(layer);
      } catch (error) {
        console.error("Failed to load georaster:", error);
        onError?.(
          `Failed to load raster: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    };

    loadGeoRaster();

    return () => {
      if (layerRef.current && map) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map, url, onError]);

  return null;
};

// Auto Fit Bounds Component
interface AutoFitBoundsProps {
  vectorQueries: any[];
  rasterQueries: any[];
  mapReady: boolean;
  targetLayerName: string | null;
}

const AutoFitBounds: React.FC<AutoFitBoundsProps> = ({
  vectorQueries,
  rasterQueries,
  mapReady,
  targetLayerName,
}) => {
  const map = useMap();

  useEffect(() => {
    if (map) map.invalidateSize({ debounceMoveend: true });
  }, [map]);

  useEffect(() => {
    if (!mapReady) return;

    if (targetLayerName) {
      // Fit to specific layer
      const targetVector = vectorQueries.find(
        (q) => q.data?.name === targetLayerName
      );
      const targetRaster = rasterQueries.find(
        (q) => q.data?.name === targetLayerName
      );

      if (targetVector?.data?.data) {
        const geoJsonLayer = L.geoJSON(targetVector.data.data);
        const bounds = geoJsonLayer.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [50, 50] });
        }
      }
    } else {
      // Fit to all layers
      const bounds = L.latLngBounds([]);
      let hasValidBounds = false;

      vectorQueries.forEach((q) => {
        if (q.data?.data) {
          const geoJsonLayer = L.geoJSON(q.data.data);
          const layerBounds = geoJsonLayer.getBounds();
          if (layerBounds.isValid()) {
            bounds.extend(layerBounds);
            hasValidBounds = true;
          }
        }
      });

      if (hasValidBounds) {
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }, [map, mapReady, vectorQueries, rasterQueries, targetLayerName]);

  return null;
};

// Click Handler Component
interface ClickHandlerProps {
  onFeatureClick: (properties: any, lngLat: L.LatLng) => void;
}

const ClickHandler: React.FC<ClickHandlerProps> = ({ onFeatureClick }) => {
  useMapEvents({
    click: (e) => {
      // For GeoJSON layers, we'll handle clicks via the GeoJSON component's eventHandlers
      // This is just for clearing popup when clicking on empty space
      onFeatureClick(null, e.latlng);
    },
  });

  return null;
};

const MapDrawer: React.FC<MapDrawerProps> = ({ isExpanded }) => {
  const [mapReady, setMapReady] = useState(false);
  const [layerProgress, setLayerProgress] = useState<LayerProgress>({});
  const [popupInfo, setPopupInfo] = useState<{
    lng: number;
    lat: number;
    properties: any;
  } | null>(null);

  const selectedLayers = useSelector(selectSelectedLayers);
  const { id: sessionId } = useParams<{ id: string }>();
  const targetLayerForFit = useSelector(selectTargetLayerForFit);
  const { subscribe } = useSSE();

  const BACKEND_URL = import.meta.env?.VITE_API_BASE_URL
    ? new URL(import.meta.env.VITE_API_BASE_URL).origin
    : "";

  const rasterLayers = selectedLayers.filter((l) =>
    rasterExtensions.some((ext) => l.name.toLowerCase().endsWith(ext))
  );
  const vectorLayers = selectedLayers.filter(
    (l) => !rasterExtensions.some((ext) => l.name.toLowerCase().endsWith(ext))
  );

  const queryClient = useQueryClient();

  const handleSSEMessage = useCallback(
    (msg: any) => {
      if (msg.type === "TASK_STATE" && msg.data.name === "convert_tif_to_cog") {
        const filename = msg.data.filename;

        switch (msg.data.status) {
          case "PROGRESS":
            setLayerProgress((prev) => ({
              ...prev,
              [filename]: {
                isProcessing: true,
                progress: msg.data.progress ?? 0,
                message: `Converting ${filename.split("/").pop()}`,
              },
            }));
            break;

          case "SUCCESS":
            setLayerProgress((prev) => ({
              ...prev,
              [filename]: {
                isProcessing: false,
                progress: 100,
                message: "Ready",
              },
            }));
            queryClient.invalidateQueries({
              predicate: (query) => {
                const key = query.queryKey as string[];
                return (
                  key[0] === "raster" &&
                  key[1] === filename &&
                  key[2] === sessionId
                );
              },
            });

            setTimeout(() => {
              setLayerProgress((prev) => {
                const newState = { ...prev };
                delete newState[filename];
                return newState;
              });
            }, 2000);
            break;

          case "FAILURE":
            setLayerProgress((prev) => ({
              ...prev,
              [filename]: {
                isProcessing: false,
                progress: null,
                message: `Failed: ${filename.split("/").pop()}`,
              },
            }));
            break;
        }
      }
    },
    [queryClient, sessionId]
  );

  useEffect(() => {
    const unsubscribe = subscribe(handleSSEMessage);
    return unsubscribe;
  }, [subscribe, handleSSEMessage]);

  const rasterQueries = useQueries({
    queries: rasterLayers.map((layer) => ({
      queryKey: ["raster", layer.name, sessionId],
      queryFn: async () => {
        const res = await api.get("/visualizations/cog", {
          params: { filename: layer.name, session_id: sessionId },
        });

        if (res.data.is_processing) {
          setLayerProgress((prev) => ({
            ...prev,
            [layer.name]: {
              isProcessing: true,
              progress: 0,
              message: `Preparing ${layer.name.split("/").pop()}`,
            },
          }));
          return null;
        }

        return {
          url: `${BACKEND_URL}${res.data.url}`,
          name: layer.name,
        };
      },
      enabled: isExpanded,
      staleTime: Infinity,
      cacheTime: Infinity,
    })),
  });

  const vectorQueries = useQueries({
    queries: vectorLayers.map((layer) => ({
      queryKey: ["vector", layer.name, sessionId],
      queryFn: async () => {
        const { data } = await api.get("/visualizations/to-geojson", {
          params: { filenames: layer.name, session_id: sessionId },
        });
        return { name: layer.name, data: data[layer.name] };
      },
      enabled: isExpanded,
      staleTime: Infinity,
      cacheTime: Infinity,
    })),
  });

  const isLoading =
    rasterQueries.some((q) => q.isLoading) ||
    vectorQueries.some((q) => q.isLoading);
  const mapError =
    rasterQueries.some((q) => q.isError) ||
    vectorQueries.some((q) => q.isError);

  const renderDefaultMap = () => (
    <div id="map-container" className="relative w-full h-full">
      <MapContainer
        className="map"
        center={[0, 0]}
        zoom={2}
        style={{ width: "100%", height: "100%" }}
        zoomControl={false}
      >
        <TileLayer
          zIndex={LAYER_Z_INDICES.BASE_TILE}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
      </MapContainer>
    </div>
  );

  useEffect(() => {
    if (mapReady) {
      setMapReady(false);
    }
  }, [isExpanded]);

  if (!isExpanded || selectedLayers.length === 0) return renderDefaultMap();
  if (mapError) return <p className="text-red-500">Map loading failed</p>;

  const handleFeatureClick = (properties: any, lngLat: L.LatLng) => {
    if (properties) {
      setPopupInfo({
        lng: lngLat.lng,
        lat: lngLat.lat,
        properties,
      });
    } else {
      setPopupInfo(null);
    }
  };

  return (
    <div id="map-container" className="relative w-full h-full">
      <LayerProgressPill layerProgress={layerProgress} />

      <MapContainer
        className="map"
        center={[0, 0]}
        zoom={2}
        scrollWheelZoom={true}
        whenReady={() => setMapReady(true)}
      >
        <TileLayer
          zIndex={LAYER_Z_INDICES.BASE_TILE}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Raster Layers */}
        {rasterQueries
          .map((q) => q.data)
          .filter(Boolean)
          .map((raster) => (
            <GeoRasterLayer key={raster!.name} url={raster!.url} />
          ))}

        {/* Vector Layers */}
        {vectorQueries
          .map((q) => q.data)
          .filter(Boolean)
          .map((layerData, index) => {
            const geojson = layerData!.data;
            if (!geojson) return null;

            const color = getColorForLayer(index);

            return (
              <GeoJSON
                key={layerData!.name}
                data={geojson}
                style={(feature) => {
                  const geometryType = feature?.geometry?.type;

                  if (
                    geometryType === "Polygon" ||
                    geometryType === "MultiPolygon"
                  ) {
                    return {
                      fillColor: color,
                      fillOpacity: 0.3,
                      color: color,
                      weight: 2,
                    };
                  } else if (
                    geometryType === "LineString" ||
                    geometryType === "MultiLineString"
                  ) {
                    return {
                      color: color,
                      weight: 2,
                    };
                  }
                  return {};
                }}
                pointToLayer={(feature, latlng) => {
                  return L.circleMarker(latlng, {
                    radius: 5,
                    fillColor: color,
                    color: "#fff",
                    weight: 1,
                    opacity: 1,
                    fillOpacity: 0.8,
                  });
                }}
                eventHandlers={{
                  click: (e) => {
                    if (e.propagatedFrom?.feature?.properties) {
                      handleFeatureClick(
                        e.propagatedFrom.feature.properties,
                        e.latlng
                      );
                    }
                  },
                }}
              />
            );
          })}

        {/* Popup */}
        {popupInfo && (
          <Popup
            position={[popupInfo.lat, popupInfo.lng]}
            onClose={() => setPopupInfo(null)}
          >
            <div className="max-w-[220px] p-2 rounded bg-white/95 text-sm">
              {Object.entries(popupInfo.properties).map(([k, v]) => (
                <div key={k}>
                  <strong>{k}:</strong> {String(v)}
                </div>
              ))}
            </div>
          </Popup>
        )}

        <ClickHandler onFeatureClick={handleFeatureClick} />

        <AutoFitBounds
          vectorQueries={vectorQueries}
          mapReady={mapReady}
          rasterQueries={rasterQueries}
          targetLayerName={targetLayerForFit}
        />
      </MapContainer>

      {/* Loading overlay */}
      {isLoading && <Loading />}
      <Legend
        vectorQueries={vectorQueries}
        rasterQueries={rasterQueries}
        getColorForLayer={getColorForLayer}
      />
    </div>
  );
};

export default MapDrawer;
