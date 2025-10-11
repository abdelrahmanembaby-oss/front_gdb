import { useQueries, useQueryClient } from "@tanstack/react-query";
import {
    Layer,
    Map,
    NavigationControl,
    Popup,
    Source,
} from "@vis.gl/react-maplibre";
import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { useSSE } from "../../../../hooks/useSSE";
import {
    selectSelectedLayers,
    selectTargetLayerForFit,
} from "../../../../redux/slices/mapSlice";
import { mapColorPalette } from "../../../../utils/data";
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
                // Return TiTiler tiles URL
                // TiTiler provides tiles endpoint: /cog/tiles/{z}/{x}/{y}?url=<file_path>
                return {
                    name: layer.name,
                    tilesUrl: `${BACKEND_URL}${res.data.url}`,
                    // bounds: res.data.bounds, // Optional: if your backend returns bounds
                    // minzoom: res.data.minzoom || 0,
                    // maxzoom: res.data.maxzoom || 22,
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
                return { name: layer.name, data: data[layer.name] };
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
            <LayerProgressPill layerProgress={layerProgress} />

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

                {/* Raster Layers - Using TiTiler */}
                {rasterQueries
                    .map((q) => q.data)
                    .filter(Boolean)
                    .map((raster) => {
                        const layerId = raster!.name.replace(/\W+/g, "_");

                        return (
                            <Source
                                key={`${layerId}_src`}
                                id={`${layerId}_src`}
                                type="raster"
                                tiles={[raster!.tilesUrl]}
                                tileSize={256}
                            // minzoom={raster!.minzoom}
                            // maxzoom={raster!.maxzoom}
                            // bounds={raster!.bounds}
                            >
                                <Layer
                                    id={`${layerId}_layer`}
                                    type="raster"
                                    paint={{
                                        "raster-opacity": 0.85,
                                    }}
                                />
                            </Source>
                        );
                    })}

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

                {/* <AutoFitBounds
                    vectorQueries={vectorQueries}
                    mapReady={mapReady}
                    rasterQueries={rasterQueries}
                    targetLayerName={targetLayerForFit}
                /> */}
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
