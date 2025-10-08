import { cogProtocol } from "@geomatico/maplibre-cog-protocol";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import {
  Layer,
  Map,
  NavigationControl,
  Popup,
  Source,
} from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import React, { useCallback, useEffect, useState } from "react";
import { FiLoader } from "react-icons/fi";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import GeoRasterLayer from "../../../../components/GeoRasterLayer";
import { useSSE } from "../../../../hooks/useSSE";
import {
  selectSelectedLayers,
  selectTargetLayerForFit,
} from "../../../../redux/slices/mapSlice";
import { mapColorPalette } from "../../../../utils/data";
import AutoFitBounds from "./AutoFitBounds";
import Legend from "./Legend";
import Loading from "./Loading";

maplibregl.addProtocol("cog", cogProtocol);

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

  const selectedLayers = useSelector(selectSelectedLayers);
  const { id: sessionId } = useParams<{ id: string }>();
  const [popupInfo, setPopupInfo] = useState<{
    lng: number;
    lat: number;
    properties: any;
  } | null>(null);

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
      if (
        msg.type === "TASK_STATE" &&
        msg.data.task_name === "convert_tif_to_cog"
      ) {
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
            // Refetch the query for this layer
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

            // Clear banner after a brief moment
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
      enabled: isExpanded,
      staleTime: Infinity,
      cacheTime: Infinity,
    })),
  });

  // console.log(rasterQueries
  //         .map((q) => q.data))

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

  // Get active processing layers
  const processingLayers = Object.entries(layerProgress).filter(
    ([_, status]) => status.isProcessing
  );

  const renderDefaultMap = () => (
    <Map
      initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
      style={{ width: "100%", height: "100%" }}
      mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
    >
      <NavigationControl position="top-right" />
    </Map>
  );

  useEffect(() => {
    if (mapReady) {
      setMapReady(false);
    }
  }, [isExpanded]);

  if (!isExpanded || selectedLayers.length === 0) return renderDefaultMap();
  if (mapError) return <p className="text-red-500">Map loading failed</p>;

  return (
    <div className="relative w-full h-full">
      {/* Processing Banner */}
      {/* Subtle Processing Indicator */}
      {processingLayers.length > 0 &&
        (() => {
          const total = processingLayers.reduce(
            (acc, [, status]) => acc + (status.progress ?? 0),
            0
          );
          const count = processingLayers.filter(
            ([, status]) => status.progress !== null
          ).length;
          const avgProgress = count > 0 ? Math.round(total / count) : null;

          return (
            <div className="absolute top-4 right-4 z-10 bg-white/90 backdrop-blur-sm shadow-sm rounded-full px-2 py-1 flex items-center gap-1 text-xs border border-gray-200">
              <FiLoader className="animate-spin text-blue-500" size={12} />
              <span className="text-gray-700">
                Processing rasters
                {avgProgress !== null ? ` (${avgProgress}%)` : ""}
              </span>
            </div>
          );
        })()}

      <Map
        initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
        style={{ width: "100%", height: "100%" }}
        onLoad={() => setMapReady(true)}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        onClick={(e) => {
          const features = e.target.queryRenderedFeatures(e.point);
          if (features.length > 0) {
            setPopupInfo({
              lng: e.lngLat.lng,
              lat: e.lngLat.lat,
              properties: features[0].properties,
            });
          } else {
            setPopupInfo(null);
          }
        }}
      >
        <NavigationControl position="top-right" />

        {/* Raster Layers */}
        {rasterQueries
          .map((q) => q.data)
          .filter(Boolean)
          .map((raster) => (
            <GeoRasterLayer key={raster!.name} tifUrl={raster!.url} />
          ))}

        {/* Vector Layers */}
        {vectorQueries
          .map((q) => q.data)
          .filter(Boolean)
          .map((layerData, index) => {
            const filename = layerData!.name;
            const geojson = layerData!.data;

            if (!geojson) return null;

            const layerId = filename.replace(/\W+/g, "_");
            const color = getColorForLayer(index);

            return (
              <Source
                key={layerId}
                id={`${layerId}_src`}
                type="geojson"
                data={geojson}
              >
                <Layer
                  id={`${layerId}_fill`}
                  type="fill"
                  paint={{ "fill-color": color, "fill-opacity": 0.3 }}
                  filter={["==", ["geometry-type"], "Polygon"]}
                />
                <Layer
                  id={`${layerId}_line`}
                  type="line"
                  paint={{ "line-color": color, "line-width": 2 }}
                  filter={["==", ["geometry-type"], "LineString"]}
                />
                <Layer
                  id={`${layerId}_point`}
                  type="circle"
                  paint={{
                    "circle-radius": 5,
                    "circle-color": color,
                    "circle-stroke-width": 1,
                    "circle-stroke-color": "#fff",
                  }}
                  filter={["==", ["geometry-type"], "Point"]}
                />
              </Source>
            );
          })}

        {/* Popup */}
        {popupInfo && (
          <Popup
            longitude={popupInfo.lng}
            latitude={popupInfo.lat}
            closeButton
            closeOnClick
            onClose={() => setPopupInfo(null)}
            anchor="top"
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

        <AutoFitBounds
          vectorQueries={vectorQueries}
          mapReady={mapReady}
          rasterQueries={rasterQueries}
          targetLayerName={targetLayerForFit}
        />
      </Map>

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
