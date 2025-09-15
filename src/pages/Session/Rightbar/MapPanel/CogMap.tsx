import { type FC, useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import GeoRasterLayer from "../../../../components/GeoRasterLayer";

interface CogMapProps {
  tifUrl: string;
}

const CogMap: FC<CogMapProps> = ({ tifUrl }) => {
  const [mapError, setMapError] = useState<string | null>(null);

  return (
    <div className="w-full h-[80vh] border rounded overflow-hidden">
      <MapContainer
        center={[0, 0]}
        zoom={2}
        style={{ height: "100%", width: "100%" }}
        preferCanvas
        maxZoom={28}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="http://osm.org/copyright">OpenStreetMap</a>'
        />
        <GeoRasterLayer
          url={tifUrl}
          onError={(error: string) => setMapError(error)}
        />
      </MapContainer>
      {mapError && <p className="text-red-500 text-sm mt-2">{mapError}</p>}
    </div>
  );
};

export default CogMap;
