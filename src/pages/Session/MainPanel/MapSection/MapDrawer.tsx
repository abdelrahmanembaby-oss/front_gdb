import {
  selectLayerProgress,
  selectSelectedLayers,
  setIsExpanded,
  setSelectedLayers,
} from "@/redux/slices/mapSlice";
import { cogProtocol } from "@geomatico/maplibre-cog-protocol";
import { NavigationControl, Map as ReactMap } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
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

const MapDrawer: React.FC<MapDrawerProps> = ({ isExpanded }) => {
  const [popupInfo, setPopupInfo] = useState<{
    lng: number;
    lat: number;
    properties: any;
    layer?: string;
  } | null>(null);

  const dispatch = useDispatch();
  const selectedLayers = useSelector(selectSelectedLayers);
  const layerProgress = useSelector(selectLayerProgress);
  const { id: sessionId } = useParams<{ id: string }>();

  const thematicLayers = selectedLayers.filter(
    (l) => l.layerType === "thematic"
  );

  // Initialize PMTiles protocol
  useEffect(() => {
    const protocol = new Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
    maplibregl.addProtocol("cog", cogProtocol);
    return () => {
      maplibregl.removeProtocol("pmtiles");
      maplibregl.removeProtocol("cog");
    };
  }, []);

  useEffect(() => {
    dispatch(setSelectedLayers([]));
    dispatch(setIsExpanded(false));
  }, [sessionId, dispatch]);

  const handleFeatureClick = (e: any) => {
    const map = e.target as maplibregl.Map;
    if (!map) return;

    // Query all visible features at the clicked point
    const features = map.queryRenderedFeatures(e.point);

    // Filter out basemap features - only show popups for our custom layers
    const customFeatures = features.filter((feature) => {
      const source = feature.source;
      // Exclude basemap sources (Carto and Esri basemaps)
      return (
        source &&
        !source.startsWith("carto") &&
        source !== "esri-world-imagery"
      );
    });

    if (!customFeatures.length) {
      setPopupInfo(null);
      return;
    }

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
      // Special handling for thematic (choropleth) layers
      const valueField =
        thematicMatch.mapConfig?.column || Object.keys(properties)[0];
      const value = properties[valueField];

      setPopupInfo({
        lng: e.lngLat.lng,
        lat: e.lngLat.lat,
        properties: {
          Layer: thematicMatch.name,
          Value: value ?? "N/A",
          Field: valueField,
          ...properties,
        },
        layer: `${thematicMatch.name} (Thematic)`,
      });
    } else {
      // Default vector/raster popup
      setPopupInfo({
        lng: e.lngLat.lng,
        lat: e.lngLat.lat,
        properties,
        layer: layerSource,
      });
    }
  };

  return (
    <div className="relative w-full h-full">
      {isExpanded && <LayerProgressPill layerProgress={layerProgress} />}

      <ReactMap
        initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        onClick={handleFeatureClick}
      >
        <NavigationControl position="top-right" />
        <BasemapToggle />
        <ThematicLayers />
        <VectorLayers />
        <RasterLayers />
        {/* <FlatGeobufSource
          minZoom={0}
          maxZoom={22}
          id="counties"
          url="http://localhost:8000/workspace/a85e4ddb-a97a-42a2-91fa-11c69728db0b/output_4326.fgb"
          layerType="fill"
          paint={{
            "fill-color": "#0000FF",
            "fill-opacity": 0.4,
          }}
        /> */}
        <Popup popupInfo={popupInfo} onClose={() => setPopupInfo(null)} />
      </ReactMap>

      <Legend />
    </div>
  );
};

export default MapDrawer;
