import {
  selectLayerProgress,
  selectSelectedLayers,
  setIsExpanded,
  setSelectedLayers,
} from "@/redux/slices/mapSlice";
import { NavigationControl, Map as ReactMap } from "@vis.gl/react-maplibre";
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

interface MapDrawerProps {
  isExpanded: boolean;
}

const USER_LOCATION_ZOOM = 9;

const MapDrawer = React.memo<MapDrawerProps>(({ isExpanded }) => {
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
  const didRequestLocationRef = useRef(false);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const thematicLayers = useMemo(
    () => selectedLayers.filter((l) => l.layerType === "thematic"),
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

  const handleFeatureClick = useCallback((e: any) => {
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
  }, [thematicLayers]);

  const requestUserLocation = useCallback((map: maplibregl.Map) => {
    if (didRequestLocationRef.current) return;
    didRequestLocationRef.current = true;

    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        map.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: USER_LOCATION_ZOOM,
        });
      },
      (error) => {
        console.warn("Unable to get user location:", error);
      }
    );
  }, []);

  const handleMapLoad = useCallback((event: { target: maplibregl.Map }) => {
    mapRef.current = event.target;
    if (isExpanded) {
      requestUserLocation(event.target);
    }
  }, [isExpanded, requestUserLocation]);

  useEffect(() => {
    if (isExpanded && mapRef.current) {
      requestUserLocation(mapRef.current);
    }
  }, [isExpanded, requestUserLocation]);

  return (
    <div className="relative w-full h-full">
      {isExpanded && <LayerProgressPill layerProgress={layerProgress} />}

      <ReactMap
        initialViewState={{ longitude: 0, latitude: 0, zoom: 2 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        onClick={handleFeatureClick}
        onLoad={handleMapLoad}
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
});

MapDrawer.displayName = "MapDrawer";

export default MapDrawer;
