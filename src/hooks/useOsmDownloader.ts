import { useState, useCallback } from "react";
import type { BoundingBox, OsmLayer } from "../types/osm";
import { DEFAULT_OSM_LAYERS } from "../types/osm";
import { osmGeocodeRegion, type OsmGeocodingResult } from "../services/geocoding";
import { fetchOsmData } from "../services/overpass";
import bboxClip from "@turf/bbox-clip";
import { featureCollection } from "@turf/helpers";

export function useOsmDownloader() {
  const [layers, setLayers] = useState<OsmLayer[]>([]);
  const [bbox, setBbox] = useState<BoundingBox | null>(null);
  const [clipBbox, setClipBbox] = useState<BoundingBox | null>(null);
  
  const [isFetching, setIsFetching] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [geocodingResults, setGeocodingResults] = useState<OsmGeocodingResult[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<OsmGeocodingResult | null>(null);

  const [geojsonData, setGeojsonData] = useState<Record<string, GeoJSON.FeatureCollection>>({});
  const [exportStates, setExportStates] = useState<Record<string, { status: 'idle' | 'processing' | 'success' | 'error', message?: string }>>({});
  const [hasRequestedLayerLoad, setHasRequestedLayerLoad] = useState(false);
  
  // Total features across all active layers
  const totalFeatures = Object.values(geojsonData).reduce(
    (acc, collection) => acc + collection.features.length, 
    0
  );

  const handleGeocode = async (query: string) => {
    if (!query) {
      setGeocodingResults([]);
      return;
    }
    
    setIsGeocoding(true);
    setError(null);
    try {
      const results = await osmGeocodeRegion(query);
      setGeocodingResults(results);
    } catch (err: any) {
      setError("Failed to find location. Please try another search term.");
      setGeocodingResults([]);
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleSelectLocation = (location: OsmGeocodingResult) => {
    setSelectedLocation(location);
    setBbox({
      south: location.boundingBox[0],
      north: location.boundingBox[1],
      west: location.boundingBox[2],
      east: location.boundingBox[3],
    });
    setClipBbox(null);
    setGeocodingResults([]);
    
    // Clear previous map data to prepare for new query
    setGeojsonData({});
    setHasRequestedLayerLoad(false);
    setLayers(DEFAULT_OSM_LAYERS.map(l => ({ ...l, selected: false })));
  };

  const handleDrawBbox = (newBbox: BoundingBox) => {
    setBbox(newBbox);
    setClipBbox(null);
    setSelectedLocation(null); // Custom drawn area isn't a specific named location
    setGeojsonData({});
    setHasRequestedLayerLoad(false);
    setLayers(DEFAULT_OSM_LAYERS.map(l => ({ ...l, selected: false })));
  };

  const handleClipBbox = (newClipBbox: BoundingBox | null) => {
    setClipBbox(newClipBbox);
  };

  const handleFetchLayers = async () => {
    if (!bbox) {
      setError("Please select a region first.");
      return;
    }

    // Rough check for bounding box size to prevent massive queries - REMOVED based on user request
    // No minimum or maximum area limits applied.

    setIsFetching(true);
    setError(null);
    setGeojsonData({}); // Clear previous data
    
    try {
      const currentLayers = layers.length > 0 ? layers : DEFAULT_OSM_LAYERS;
      const activeLayers = currentLayers.filter(layer => layer.selected);
      
      if (activeLayers.length === 0) {
        setError("No layers selected. Please choose 1-2 layers before loading.");
        setIsFetching(false);
        return;
      }

      setHasRequestedLayerLoad(true);

      // Make the selected layers visible and hide the unselected ones
      setLayers(currentLayers.map(l => ({ ...l, visible: l.selected })));
      
      const newGeojsonData: Record<string, GeoJSON.FeatureCollection> = {};
      
      // Fetch layers sequentially to avoid hammering the Overpass API
      for (const layer of activeLayers) {
        try {
          // Small delay before each request (except maybe first, but easier to just delay all) to prevent 429 Too Many Requests
          if (Object.keys(newGeojsonData).length > 0) {
            await new Promise(resolve => setTimeout(resolve, 3000));
          }
          const data = await fetchOsmData(bbox, layer);
          if (data && data.features && data.features.length > 0) {
            newGeojsonData[layer.id] = data;
          }
        } catch (layerErr) {
          console.warn(`Failed to fetch layer ${layer.name}:`, layerErr);
          // Continue fetching other layers despite failure
        }
      }
      
      setGeojsonData(newGeojsonData);
      
      if (Object.keys(newGeojsonData).length === 0) {
        setError("Area too large or data unavailable. Please try a smaller area or a different location..");
                }
    } catch (err: any) {
        setError("Area too large or data unavailable. Please try a smaller area or a different location..");
    } finally {
      setIsFetching(false);
    }
  };

  const toggleLayerVisibility = (layerId: string) => {
    setLayers(prev => prev.map(l => 
      l.id === layerId ? { ...l, visible: !l.visible } : l
    ));
    
    // Check if we need to remove the data from state
    const layer = layers.find(l => l.id === layerId);
    if (layer && layer.visible && geojsonData[layerId]) {
       // Optional: We can keep it in memory but not render it, which is achieved in the component layer mapping.
    } else if (layer && !layer.visible && bbox) {
       // If turning on a layer that wasn't fetched, we'd need to fetch it.
       // For simplicity in this demo, they need to click "Fetch Data" again if they toggle new layers on.
    }
  };

  const toggleLayerSelection = (layerId: string) => {
    setLayers(prev => prev.map(l => 
      l.id === layerId ? { ...l, selected: !l.selected } : l
    ));
  };
  
  // Helper to clip features if a clipBbox is defined
  const getDownloadableData = useCallback((layerId: string): GeoJSON.FeatureCollection | null => {
    const data = geojsonData[layerId];
    if (!data) return null;

    if (!clipBbox) return data;

    const clipBounds: [number, number, number, number] = [
      clipBbox.west,
      clipBbox.south,
      clipBbox.east,
      clipBbox.north,
    ];
    const isPointInsideBbox = (coords: number[]): boolean => {
      const [lng, lat] = coords;
      return (
        lng >= clipBounds[0] &&
        lng <= clipBounds[2] &&
        lat >= clipBounds[1] &&
        lat <= clipBounds[3]
      );
    };

    const hasGeometryContent = (geometry: GeoJSON.Geometry | null | undefined): boolean => {
      if (!geometry) return false;
      switch (geometry.type) {
        case "Point":
          return Array.isArray(geometry.coordinates) && geometry.coordinates.length >= 2;
        case "MultiPoint":
        case "LineString":
          return Array.isArray(geometry.coordinates) && geometry.coordinates.length > 0;
        case "MultiLineString":
        case "Polygon":
          return Array.isArray(geometry.coordinates) && geometry.coordinates.some((part) => Array.isArray(part) && part.length > 0);
        case "MultiPolygon":
          return Array.isArray(geometry.coordinates) && geometry.coordinates.some((poly) =>
            Array.isArray(poly) && poly.some((ring) => Array.isArray(ring) && ring.length > 0)
          );
        case "GeometryCollection":
          return Array.isArray(geometry.geometries) && geometry.geometries.some((g) => hasGeometryContent(g));
        default:
          return false;
      }
    };

    const clippedFeatures: any[] = [];
    
    for (const feature of data.features) {
      if (!feature.geometry) continue;

      try {
        if (
          feature.geometry.type === "Polygon" ||
          feature.geometry.type === "MultiPolygon" ||
          feature.geometry.type === "LineString" ||
          feature.geometry.type === "MultiLineString"
        ) {
          const clipped = bboxClip(feature as any, clipBounds);
          if (hasGeometryContent(clipped.geometry)) {
            clipped.properties = feature.properties;
            clippedFeatures.push(clipped);
          }
          continue;
        }

        if (feature.geometry.type === "Point") {
          const inside = isPointInsideBbox(feature.geometry.coordinates);
          if (inside) {
            clippedFeatures.push(feature);
          }
          continue;
        }

        if (feature.geometry.type === "MultiPoint") {
          const filteredCoords = feature.geometry.coordinates.filter((coords) => isPointInsideBbox(coords));
          if (filteredCoords.length > 0) {
            clippedFeatures.push({
              ...feature,
              geometry: {
                type: "MultiPoint",
                coordinates: filteredCoords,
              },
            });
          }
          continue;
        }
      } catch (e) {
        console.warn("Failed to clip feature, skipping it:", e);
      }
    }

    return featureCollection(clippedFeatures);
  }, [geojsonData, clipBbox]);

  const applyClip = useCallback(() => {
    if (!clipBbox) return;
    const newGeojsonData: Record<string, GeoJSON.FeatureCollection> = {};
    for (const layerId of Object.keys(geojsonData)) {
      const clipped = getDownloadableData(layerId);
      if (clipped) {
        newGeojsonData[layerId] = clipped;
      }
    }
    setGeojsonData(newGeojsonData);
    setClipBbox(null);
  }, [clipBbox, geojsonData, getDownloadableData]);

  const cancelClip = useCallback(() => {
    setClipBbox(null);
  }, []);

  const downloadLayer = (layerId: string) => {
    const dataToDownload = getDownloadableData(layerId);
    if (!dataToDownload || dataToDownload.features.length === 0) return;

    const layer = layers.find(l => l.id === layerId);
    const filename = `${layer?.name.toLowerCase().replace(/\s+/g, '_')}_${new Date().getTime()}.geojson`;
    
    const blob = new Blob([JSON.stringify(dataToDownload, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadAllSelected = () => {
    const selectedLayers = layers.filter(l => l.selected);
    if (selectedLayers.length === 0) return;

    // Combine all selected layers into one FeatureCollection
    const allFeatures: any[] = [];
    selectedLayers.forEach(layer => {
      const data = getDownloadableData(layer.id);
      if (data) {
        allFeatures.push(...data.features);
      }
    });

    if (allFeatures.length === 0) return;

    const combinedCollection = featureCollection(allFeatures);
    const filename = `osm_vector_export_${new Date().getTime()}.geojson`;
    
    const blob = new Blob([JSON.stringify(combinedCollection, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportLayerToGcs = async (layerId: string) => {
    const searchParams = new URLSearchParams(window.location.search);
    const sessionId = searchParams.get("sessionId") || localStorage.getItem("griidai_active_session");
    if (!sessionId) {
      setExportStates(prev => ({ ...prev, [layerId]: { status: 'error', message: 'Please open a session first, then come back' } }));
      setTimeout(() => {
        setExportStates(prev => ({ ...prev, [layerId]: { status: 'idle' } }));
      }, 5000);
      return;
    }

    const dataToExport = getDownloadableData(layerId);
    if (!dataToExport || dataToExport.features.length === 0) {
      setExportStates(prev => ({ ...prev, [layerId]: { status: 'error', message: 'No data to export' } }));
      setTimeout(() => {
        setExportStates(prev => ({ ...prev, [layerId]: { status: 'idle' } }));
      }, 5000);
      return;
    }

    const layer = layers.find(l => l.id === layerId) || DEFAULT_OSM_LAYERS.find(l => l.id === layerId);
    const layerName = layer?.name || layerId;

    setExportStates(prev => ({ ...prev, [layerId]: { status: 'processing', message: 'Sending to GriidAi...' } }));

    try {
      const { ingestOsmLayer } = await import('../services/osmIngestApi');
      const result = await ingestOsmLayer({
        sessionId,
        bbox: bbox!,
        layerName,
        geojsonData: dataToExport,
      });

      setExportStates(prev => ({
        ...prev,
        [layerId]: {
          status: 'success',
          message: "We're working on your data Keep an eye on its progress in your chat storage",
        },
      }));
      setTimeout(() => {
        setExportStates(prev => ({ ...prev, [layerId]: { status: 'idle' } }));
      }, 8000);

    } catch (err: any) {
      const msg = err?.response?.data?.detail?.message || err?.response?.data?.detail || err.message || 'Export failed';
      setExportStates(prev => ({ ...prev, [layerId]: { status: 'error', message: msg } }));
      setTimeout(() => {
        setExportStates(prev => ({ ...prev, [layerId]: { status: 'idle' } }));
      }, 5000);
    }
  };

  // Prepare layers map for rendering
  const activeGeoJsonLayers = layers
    .filter(l => l.visible && geojsonData[l.id])
    .map(l => ({
      ...l,
      data: geojsonData[l.id]
    }));

  const hasVisibleMapData = activeGeoJsonLayers.some(
    (layer) => !!layer.data && layer.data.features.length > 0
  );
  const canUseInGriidAi = hasRequestedLayerLoad && hasVisibleMapData;

  return {
    layers: activeGeoJsonLayers,
    allLayers: layers,
    bbox,
    clipBbox,
    isFetching,
    isGeocoding,
    error,
    geocodingResults,
    selectedLocation,
    totalFeatures,
    handleGeocode,
    handleSelectLocation,
    handleDrawBbox,
    handleClipBbox,
    applyClip,
    cancelClip,
    handleFetchLayers,
    toggleLayerVisibility,
    toggleLayerSelection,
    downloadLayer,
    downloadAllSelected,
    exportLayerToGcs,
    exportStates,
    canUseInGriidAi,
    clearError: () => setError(null)
  };
}
