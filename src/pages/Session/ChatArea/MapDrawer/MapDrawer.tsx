import { cogProtocol } from "@geomatico/maplibre-cog-protocol";
import { useQueries } from "@tanstack/react-query";
import {
  Layer,
  Map,
  NavigationControl,
  Popup,
  Source,
} from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import GeoRasterLayer from "../../../../components/GeoRasterLayer";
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

const MapDrawer: React.FC<MapDrawerProps> = ({ isExpanded }) => {
  const [mapReady, setMapReady] = useState(false);

  const selectedLayers = useSelector(selectSelectedLayers);
  const { id: sessionId } = useParams<{ id: string }>();
  const [popupInfo, setPopupInfo] = useState<{
    lng: number;
    lat: number;
    properties: any;
  } | null>(null);

  const targetLayerForFit = useSelector(selectTargetLayerForFit);

  const BACKEND_URL = import.meta.env?.VITE_API_BASE_URL
    ? new URL(import.meta.env.VITE_API_BASE_URL).origin
    : "";

  const rasterLayers = selectedLayers.filter((l) =>
    rasterExtensions.some((ext) => l.name.toLowerCase().endsWith(ext))
  );
  const vectorLayers = selectedLayers.filter(
    (l) => !rasterExtensions.some((ext) => l.name.toLowerCase().endsWith(ext))
  );

  // --- Per-layer queries using useQueries ---
  const rasterQueries = useQueries({
    queries: rasterLayers.map((layer) => ({
      queryKey: ["raster", layer.name, sessionId],
      queryFn: async () => {
        const res = await api.get("/visualizations/cog", {
          params: { filename: layer.name, session_id: sessionId },
        });
        return { url: `${BACKEND_URL}${res.data.url}`, name: layer.name };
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
        // Return consistent shape like rasterQueries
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
  }, [sessionId, isExpanded]);

  if (!isExpanded || selectedLayers.length === 0) return renderDefaultMap();
  if (mapError) return <p className="text-red-500">Map loading failed</p>;

  return (
    <div className="relative w-full h-full">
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
          .map((data, index) =>
            Object.entries(data!).map(([filename, geojson]) => {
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
            })
          )}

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
