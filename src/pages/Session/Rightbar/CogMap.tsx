import { cogProtocol } from "@geomatico/maplibre-cog-protocol";
import { Map } from "@vis.gl/react-maplibre";
import maplibregl from "maplibre-gl";
import { type FC } from "react";
import GeoRasterLayer from "../../../components/GeoRasterLayer";

maplibregl.addProtocol("cog", cogProtocol);

interface CogMapProps {
  tifUrl: string;
}

const COGMap: FC<CogMapProps> = ({ tifUrl }) => {
  return (
    <div className="h-[80vh] w-full overflow-hidden">
      <Map
        style={{ width: "100%", height: "100%" }}
        mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
        initialViewState={{ longitude: 1.83369, latitude: 41.5937, zoom: 14 }}
      >
        <GeoRasterLayer tifUrl={tifUrl} />
      </Map>
    </div>
  );
};

export default COGMap;
