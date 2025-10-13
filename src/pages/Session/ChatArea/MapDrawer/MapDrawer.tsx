import { useQueries, useQueryClient } from "@tanstack/react-query";
import L from "leaflet";
import React, { useCallback, useEffect, useState } from "react";
import {
  GeoJSON,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import GR from "../../../../components/GR";
import { useSSE } from "../../../../hooks/useSSE";
import {
  selectSelectedLayers,
  selectTargetLayerForFit,
  setSelectedLayers,
} from "../../../../redux/slices/mapSlice";
import { LAYER_Z_INDICES, mapColorPalette } from "../../../../utils/data";
import AutoFitBounds from "./AutoFitBounds";
import InvalidateSize from "./InvalidateSize";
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

// Click Handler Component
interface ClickHandlerProps {
  onFeatureClick: (properties: any, lngLat: L.LatLng) => void;
}

const ClickHandler: React.FC<ClickHandlerProps> = ({ onFeatureClick }) => {
  const map = useMap();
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
  const [basemap, setBasemap] = useState<"osm" | "satellite">("osm");

  const dispatch = useDispatch();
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
        // Track processing state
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
      enabled: isExpanded && !!sessionId,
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
        return {
          name: layer.name,
          data: data[layer.name].geojson,
          metadata: data[layer.name].metadata,
        };
      },
      enabled: isExpanded && !!sessionId,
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

  useEffect(() => {
    dispatch(setSelectedLayers([]));
  }, [sessionId]);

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
      {isExpanded && <LayerProgressPill layerProgress={layerProgress} />}
      {isExpanded && (
        <div className="text-xs absolute top-2 right-2 z-50 bg-white p-2 rounded shadow">
          <button
            className={`px-2 py-1 ${basemap === "osm" ? "bg-gray-300" : ""}`}
            onClick={() => setBasemap("osm")}
          >
            OSM
          </button>
          <button
            className={`px-2 py-1 ml-1 ${basemap === "satellite" ? "bg-gray-300" : ""
              }`}
            onClick={() => setBasemap("satellite")}
          >
            Satellite
          </button>
        </div>
      )}
      <MapContainer
        className="map"
        center={[0, 0]}
        zoom={2}
        scrollWheelZoom={true}
        whenReady={() => {
          setMapReady(true);
        }}
      >
        {basemap === "osm" && (
          <TileLayer
            zIndex={LAYER_Z_INDICES.BASE_TILE}
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
        )}
        {basemap === "satellite" && (
          <TileLayer
            zIndex={LAYER_Z_INDICES.BASE_TILE}
            attribution="Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          />
        )}

        {/* Raster Layers */}
        {rasterQueries.map((q, queryIndex) => {
          if (!q.data) return null;
          return (
            <GR
              key={`raster-${q.data.name}`}
              index={queryIndex}
              url={q.data.url}
            />
          );
        })}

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
                key={`vector-${layerData!.name}`}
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
                    L.DomEvent.stopPropagation(e);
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
            closeButton={true}
            autoClose={false}
            closeOnClick={false}
          >
            <div className="max-w-[220px] p-2 text-sm">
              {Object.entries(popupInfo.properties).map(([k, v]) => (
                <div key={k} className="mb-1">
                  <strong className="text-gray-700">{k}:</strong>{" "}
                  <span className="text-gray-900">{String(v)}</span>
                </div>
              ))}
            </div>
          </Popup>
        )}

        <ClickHandler onFeatureClick={handleFeatureClick} />

        <AutoFitBounds
          vectorQueries={vectorQueries}
          mapReady={mapReady}
          targetLayerName={targetLayerForFit}
        />
        <InvalidateSize />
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
