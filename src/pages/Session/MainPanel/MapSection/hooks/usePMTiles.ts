import { Protocol } from "pmtiles";
import maplibregl from "maplibre-gl";
import { useEffect } from "react";

export const usePMTiles = () => {
  useEffect(() => {
    const protocol = new Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
    return () => {
      maplibregl.removeProtocol("pmtiles");
    };
  }, []);
};
