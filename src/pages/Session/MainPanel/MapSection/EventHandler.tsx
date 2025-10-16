import { useMapEvents } from "react-leaflet";

// Click Handler Component
interface EventHandlerProps {
  onFeatureClick: (properties: any, lngLat: L.LatLng) => void;
}

const EventHandler: React.FC<EventHandlerProps> = ({ onFeatureClick }) => {
  useMapEvents({
    click: (e) => {
      onFeatureClick(null, e.latlng);
    },
  });

  return null;
};

export default EventHandler;
