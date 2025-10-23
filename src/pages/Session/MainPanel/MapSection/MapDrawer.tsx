import { useQueries, useQueryClient } from "@tanstack/react-query";
import L from "leaflet";
import React, { useCallback, useEffect, useState } from "react";
import {
  GeoJSON,
  LayersControl,
  MapContainer,
  Popup,
  TileLayer,
} from "react-leaflet";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import GR from "../../../../components/GR";
import { useSSE } from "../../../../hooks/useSSE";
import {
  selectSelectedLayers,
  selectTargetLayerForFit,
  setIsExpanded,
  setSelectedLayers,
} from "../../../../redux/slices/mapSlice";
import { mapColorPalette } from "../../../../utils/data";
import { getBasename } from "../../../../utils/files";
import AutoFitBounds from "./AutoFitBounds";
import EventHandler from "./EventHandler";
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

const MapDrawer: React.FC<MapDrawerProps> = ({ isExpanded }) => {
  const [mapReady, setMapReady] = useState(false);
  const [layerProgress, setLayerProgress] = useState<LayerProgress>({});
  const [popupInfo, setPopupInfo] = useState<{
    lng: number;
    lat: number;
    properties: any;
  } | null>(null);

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
    (l) =>
      !rasterExtensions.some((ext) => l.name.toLowerCase().endsWith(ext)) &&
      !(l.layerType === "thematic" && l.mapConfig)
  );

  const thematicLayers = selectedLayers.filter(
    (l: any) => l.layerType === "thematic" && l.mapConfig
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
                message: `Converting ${getBasename(filename)}`,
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
                message: `Failed: ${getBasename(filename)}`,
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
              message: `Preparing ${getBasename(layer.name)}`,
            },
          }));
          return null;
        }

        return {
          url: `${BACKEND_URL}${res.data.url}`,
          name: layer.name,
        };
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.name === layer.name),
      staleTime: Infinity,
      cacheTime: Infinity,
      gcTime: Infinity,
    })),
  });

  const vectorQueries = useQueries({
    queries: vectorLayers.map((layer) => ({
      queryKey: ["vector", layer.name, sessionId],
      queryFn: async () => {
        const { data } = await api.get("/files/to-geojson", {
          params: { filenames: layer.name, session_id: sessionId },
        });
        return {
          name: layer.name,
          data: data[layer.name].geojson,
          metadata: data[layer.name].metadata,
        };
      },
      enabled:
        isExpanded &&
        !!sessionId &&
        selectedLayers.some((l) => l.name === layer.name),
      staleTime: Infinity,
      cacheTime: Infinity,
      gcTime: Infinity,
    })),
  });

  const isLoading =
    rasterQueries.some((q) => q.isLoading) ||
    vectorQueries.some((q) => q.isLoading);

  useEffect(() => {
    dispatch(setSelectedLayers([]));
    dispatch(setIsExpanded(false));
    setLayerProgress({});
  }, [sessionId, dispatch]);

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
  const { BaseLayer } = LayersControl;

  const entries = Object.entries(popupInfo?.properties ?? {}).slice(0, 5);

  return (
    <div id="map-container" className="relative w-full h-full">
      {isExpanded && <LayerProgressPill layerProgress={layerProgress} />}
      <MapContainer
        className="map"
        center={[0, 0]}
        zoom={2}
        scrollWheelZoom={true}
        whenReady={() => {
          setMapReady(true);
        }}
      >
        <LayersControl position="topright">
          <BaseLayer name="OpenStreetMap" checked>
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              zIndex={1}
            />
          </BaseLayer>

          <BaseLayer name="Satellite">
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              zIndex={1}
            />
          </BaseLayer>
        </LayersControl>

        {/* Raster Layers - only render SELECTED ones */}
        {rasterQueries
          .map((q) => q.data)
          .filter(Boolean)
          .map((layerData) => {
            if (!layerData) return null;

            // Only render if layer is in selectedLayers
            const isSelected = selectedLayers.some(
              (l) => l.name === layerData.name
            );
            if (!isSelected) return null;

            // Find the actual index in selectedLayers for consistent coloring
            const layerIndex = selectedLayers.findIndex(
              (l) => l.name === layerData.name
            );

            return (
              <GR
                key={`raster-${layerData.name}`}
                index={layerIndex}
                url={layerData.url}
              />
            );
          })}

        {/* Vector Layers - only render SELECTED ones */}
        {vectorQueries
          .map((q) => q.data)
          .filter(Boolean)
          .map((layerData) => {
            const geojson = layerData!.data;
            if (!geojson) return null;

            // Only render if layer is in selectedLayers
            const isSelected = selectedLayers.some(
              (l) => l.name === layerData!.name
            );
            if (!isSelected) return null;

            // Find the actual index in selectedLayers for consistent coloring
            const colorIndex = selectedLayers.findIndex(
              (l) => l.name === layerData!.name
            );
            const color = getColorForLayer(colorIndex);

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

        {/* Thematic Layers */}
        {thematicLayers.map((layer) => {
          if (!layer.mapConfig) return;
          const geojson = layer.mapConfig.geojson;
          const styleConfig = layer.mapConfig.styleConfig;
          const column = layer.mapConfig.column;

          return (
            <GeoJSON
              key={`thematic-${layer.name}`}
              data={geojson}
              style={(feature) => {
                const val = feature?.properties[column];
                if (styleConfig.type === "categorical") {
                  return {
                    fillColor: styleConfig.colorMap[val] || "#cccccc",
                    weight: 1,
                    color: "#000",
                    fillOpacity: 0.7,
                  };
                } else if (
                  styleConfig.type === "binned" ||
                  styleConfig.type === "gradient"
                ) {
                  const idx =
                    styleConfig.type === "binned"
                      ? styleConfig.bins.findIndex(
                        (b: number, i: number) =>
                          val >= b && val < (styleConfig.bins[i + 1] ?? b)
                      )
                      : 0;
                  return {
                    fillColor: styleConfig.colors[idx] || "#cccccc",
                    weight: 1,
                    color: "#000",
                    fillOpacity: 0.7,
                  };
                }
                return {};
              }}
              onEachFeature={(feature, layerLeaflet) => {
                if (!layer.mapConfig) return;
                if (layer.mapConfig.tooltipFields) {
                  const tooltipContent = layer.mapConfig.tooltipFields
                    .map(
                      (f: string) =>
                        `<strong>${f}:</strong> ${feature.properties[f] ?? "-"}`
                    )
                    .join("<br/>");
                  layerLeaflet.bindTooltip(tooltipContent);
                }
              }}
            />
          );
        })}

        {/* Popup */}
        {popupInfo && (
          <Popup
            position={[popupInfo.lat, popupInfo.lng]}
            closeButton={true}
            autoClose={false}
            closeOnClick={false}
            onPopupClose={() => setPopupInfo(null)}
          >
            {entries.map(([k, v]) => (
              <div key={k} className="mb-1">
                <strong className="text-gray-700">{k}:</strong>{" "}
                <span className="text-gray-900">{String(v)}</span>
              </div>
            ))}
            {Object.keys(popupInfo.properties).length > 5 && (
              <div className="text-sm text-gray-500">…and more</div>
            )}
          </Popup>
        )}

        <EventHandler onFeatureClick={handleFeatureClick} />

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
        selectedLayers={selectedLayers}
      />
    </div>
  );
};

export default MapDrawer;
