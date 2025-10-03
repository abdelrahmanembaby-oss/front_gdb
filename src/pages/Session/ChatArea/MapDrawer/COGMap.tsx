import { cogProtocol } from "@geomatico/maplibre-cog-protocol";
import { Map } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import { type FC, useMemo } from "react";
import GeoRasterLayer from "../../../../components/GeoRasterLayer";

maplibregl.addProtocol("cog", cogProtocol);

interface CogMapProps {
  tifUrl: string;
}

const COGMap: FC<CogMapProps> = ({ tifUrl }) => {
  const initialViewState = useMemo(
    () => ({
      longitude: 0,
      latitude: 0,
      zoom: 2,
    }),
    []
  );

  return (
    <Map
      initialViewState={initialViewState}
      style={{ width: "100%", height: "100%" }}
      mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
    >
      <GeoRasterLayer tifUrl={tifUrl} />
    </Map>
  );
};

export default COGMap;
