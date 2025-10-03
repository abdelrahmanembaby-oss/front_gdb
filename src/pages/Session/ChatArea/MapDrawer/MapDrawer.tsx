import { cogProtocol } from "@geomatico/maplibre-cog-protocol";
import {
  Layer,
  Map,
  NavigationControl,
  Popup,
  Source,
} from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import GeoRasterLayer from "../../../../components/GeoRasterLayer";
import { selectSelectedLayers } from "../../../../redux/slices/mapSlice";
import Loading from "./Loading";
import Legend from "./Legend";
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

interface MapDrawerProps {
  isExpanded: boolean;
}

// Predefined color palette (ColorBrewer-style qualitative)
const colorPalette = [
  "#1f77b4",
  "#ff7f0e",
  "#2ca02c",
  "#d62728",
  "#9467bd",
  "#8c564b",
  "#e377c2",
  "#7f7f7f",
  "#bcbd22",
  "#17becf",
  "#393b79",
  "#637939",
  "#8c6d31",
  "#843c39",
  "#7b4173",
  "#3182bd",
  "#e6550d",
  "#31a354",
  "#756bb1",
  "#636363",
];

const getColorForLayer = (index: number) => {
  return colorPalette[index % colorPalette.length];
};

const MapDrawer: React.FC<MapDrawerProps> = ({ isExpanded }) => {
  const selectedLayers = useSelector(selectSelectedLayers);
  const { id: sessionId } = useParams<{ id: string }>();

  const [rasterUrls, setRasterUrls] = useState<{ url: string; name: string }[]>(
    []
  );
  const [geojsonData, setGeojsonData] = useState<Record<string, any> | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [popupInfo, setPopupInfo] = useState<{
    lng: number;
    lat: number;
    properties: any;
  } | null>(null);

  const BACKEND_URL = import.meta.env?.VITE_API_BASE_URL
    ? new URL(import.meta.env.VITE_API_BASE_URL).origin
    : "";

  const loadMap = useCallback(async () => {
    if (selectedLayers.length === 0) return;
    setLoading(true);
    setRasterUrls([]);
    setGeojsonData(null);
    setMapError(null);

    try {
      const rasterLayers = selectedLayers.filter((l) =>
        rasterExtensions.some((ext) => l.name.toLowerCase().endsWith(ext))
      );
      const vectorLayers = selectedLayers.filter(
        (l) =>
          !rasterExtensions.some((ext) => l.name.toLowerCase().endsWith(ext))
      );

      // Load raster URLs with filenames
      const rasterPromises = rasterLayers.map((layer) =>
        api
          .get("/visualizations/cog", {
            params: { filename: layer.name, session_id: sessionId },
          })
          .then((res) =>
            res.data.url
              ? { url: `${BACKEND_URL}${res.data.url}`, name: layer.name }
              : null
          )
      );
      const rasterResults = (await Promise.all(rasterPromises)).filter(
        Boolean
      ) as { url: string; name: string }[];
      setRasterUrls(rasterResults);

      // Load vector data
      if (vectorLayers.length > 0) {
        const { data } = await api.get("/visualizations/to-geojson", {
          params: {
            filenames: vectorLayers.map((f) => f.name).join(","),
            session_id: sessionId,
          },
        });
        setGeojsonData(data);
      }
    } catch {
      setMapError("Map loading failed");
    }
    setLoading(false);
  }, [selectedLayers, BACKEND_URL, sessionId]);

  useEffect(() => {
    if (isExpanded && selectedLayers.length > 0) {
      loadMap();
    } else {
      setRasterUrls([]);
      setGeojsonData(null);
      setMapError(null);
    }
  }, [selectedLayers, loadMap, isExpanded]);

  const renderDefaultMap = () => (
    <Map
      initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
      style={{ width: "100%", height: "100%" }}
      mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
    >
      <NavigationControl position="top-right" />
    </Map>
  );

  if (!isExpanded || selectedLayers.length === 0) return renderDefaultMap();
  if (loading) return <Loading />;

  if (mapError) return <p className="text-red-500">{mapError}</p>;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <Map
        initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
        style={{ width: "100%", height: "100%" }}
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
        {rasterUrls.map((raster, i) => (
          <GeoRasterLayer key={i} tifUrl={raster.url} />
        ))}

        {/* Vector Layers */}
        {geojsonData &&
          Object.entries(geojsonData).map(([filename, geojson], index) => {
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
            <div
              style={{
                maxWidth: 220,
                padding: "8px 12px",
                borderRadius: 8,
                fontSize: 14,
                backgroundColor: "rgba(255,255,255,0.95)",
              }}
            >
              {Object.entries(popupInfo.properties).map(([k, v]) => (
                <div key={k}>
                  <strong>{k}:</strong> {String(v)}
                </div>
              ))}
            </div>
          </Popup>
        )}
      </Map>
      <Legend geojsonData={geojsonData} rasterUrls={rasterUrls} getColorForLayer={getColorForLayer} />
    </div>
  );
};

export default MapDrawer;
