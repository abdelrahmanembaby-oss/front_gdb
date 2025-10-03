import { Map, NavigationControl, ScaleControl } from "@vis.gl/react-maplibre";
import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import api from "../../../../axios/Axios";
import { selectSelectedLayers } from "../../../../redux/slices/mapSlice";
import COGMap from "./COGMap";
import HTMLMap from "./HTMLMap";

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

const MapDrawer: React.FC<MapDrawerProps> = ({ isExpanded }) => {
  const selectedLayers = useSelector(selectSelectedLayers);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [tifUrl, setTifUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const { id: sessionId } = useParams<{ id: string }>();

  const BACKEND_URL = import.meta.env?.VITE_API_BASE_URL
    ? new URL(import.meta.env.VITE_API_BASE_URL).origin
    : "";

  const isRaster =
    selectedLayers.length === 1 &&
    rasterExtensions.some((ext) =>
      selectedLayers[0].name.toLowerCase().endsWith(ext)
    );

  const loadMap = useCallback(async () => {
    if (selectedLayers.length === 0) return;
    setLoading(true);
    setHtmlContent(null);
    setTifUrl(null);
    setMapError(null);

    if (isRaster) {
      try {
        const { data } = await api.get("/visualizations/cog", {
          params: { filename: selectedLayers[0].name, session_id: sessionId },
        });
        setTifUrl(data.url ? `${BACKEND_URL}${data.url}` : null);
      } catch {
        setMapError("Raster map loading failed");
      }
    } else {
      try {
        const { data } = await api.get("/visualizations/rendered", {
          params: {
            filenames: selectedLayers.map((f) => f.name).join(","),
            session_id: sessionId,
          },
        });
        setHtmlContent(data.html || "<p>No map found.</p>");
      } catch {
        setMapError("Vector map loading failed");
      }
    }
    setLoading(false);
  }, [selectedLayers, isRaster, BACKEND_URL]);

  useEffect(() => {
    if (isExpanded && selectedLayers.length > 0) {
      loadMap();
    } else {
      setHtmlContent(null);
      setTifUrl(null);
      setMapError(null);
    }
  }, [selectedLayers, loadMap]);

  const renderDefaultMap = () => (
    <Map
      initialViewState={{
        longitude: 0,
        latitude: 0,
        zoom: 2,
      }}
      style={{ width: "100%", height: "100%" }}
      mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
    >
      <NavigationControl position="top-right" />
      <ScaleControl position="bottom-left" />
    </Map>
  );

  // Early returns for simple cases
  if (!isExpanded || selectedLayers.length === 0) return renderDefaultMap();
  if (loading) return <p>Loading map...</p>;
  if (mapError) return <p className="text-red-500">{mapError}</p>;

  // Content-based rendering
  if (isRaster && tifUrl) return <COGMap tifUrl={tifUrl} />;
  if (htmlContent) return <HTMLMap content={htmlContent} />;

  // Fallback
  return renderDefaultMap();
};

export default MapDrawer;
