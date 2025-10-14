import { useMapEvents } from "react-leaflet";

// Click Handler Component
interface ClickHandlerProps {
    onFeatureClick: (properties: any, lngLat: L.LatLng) => void;
}

const ClickHandler: React.FC<ClickHandlerProps> = ({ onFeatureClick }) => {
    useMapEvents({
        click: (e) => {
            // For GeoJSON layers, we'll handle clicks via the GeoJSON component's eventHandlers
            // This is just for clearing popup when clicking on empty space
            onFeatureClick(null, e.latlng);
        },
    });

    return null;
};


export default ClickHandler