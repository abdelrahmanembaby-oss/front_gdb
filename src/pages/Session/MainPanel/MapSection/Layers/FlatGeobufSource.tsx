import { useEffect, useRef } from "react";
import { useMap } from "@vis.gl/react-maplibre";
import throttle from "lodash.throttle";
import { geojson } from "flatgeobuf";

export const FlatGeobufSource = ({ id, url, layerType = "fill", paint, minZoom, maxZoom }) => {
    const { current: mapWrapper } = useMap();
    const isMounted = useRef(true);
    const map = mapWrapper?.getMap();

    useEffect(() => {
        if (!map) return;
        isMounted.current = true;

        async function loadData() {
            if (!map.isStyleLoaded()) return;

            const b = map.getBounds();
            const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];

            console.log("Range-reading FlatGeobuf within bbox:", bbox);

            const features = [];
            for await (const f of geojson.deserialize(url, bbox)) {
                features.push(f);
            }

            console.log("✅ Loaded features:", features.length);
console.log("Example feature:", features[0]);

            if (!isMounted.current) return;

            const fc = { type: "FeatureCollection", features };
            if (map.getSource(id)) {
                (map.getSource(id) as maplibregl.GeoJSONSource).setData(fc);
            } else {
                map.addSource(id, { type: "geojson", data: fc });
                map.addLayer({ id, type: layerType, source: id, paint, minzoom: minZoom ?? 0, maxzoom: maxZoom ?? 22 });
            }
        }

        const throttled = throttle(loadData, 1000);
        map.on("moveend", throttled);
        map.once("load", loadData);


        return () => {
            isMounted.current = false;
            map.off("moveend", throttled);

            if (map.getLayer(id)) map.removeLayer(id);
            if (map.getSource(id)) map.removeSource(id);
        };
    }, [map, id, url]);

    return null;
};
