import { useQuery } from "@tanstack/react-query";
import { Layer, Source, useMap } from "@vis.gl/react-maplibre";
import { useEffect, useMemo, useRef, type FC } from "react";
import { useParams } from "react-router-dom";
import api from "../../../../../../axios/Axios";

interface RasterLayerProps {
  tifPath: string; // e.g., "workspace/<session_id>/_cog/<filename>.tif"
  fitOnLoad?: boolean;
}

interface BoundsResponse {
  bounds: [number | null, number | null, number | null, number | null];
}

const RasterLayer: FC<RasterLayerProps> = ({
  tifPath,
  fitOnLoad = true,
}) => {
  const { id: sessionId } = useParams<{ id: string }>();

  const safeId = useMemo(
    () => (tifPath).replace(/[^a-zA-Z0-9_-]/g, "_"),
    [tifPath]
  );

  const BACKEND_URL = useMemo(() => {
    const base = import.meta.env?.VITE_API_BASE_URL;
    return base ? new URL(base).origin : "";
  }, []);

  const { current: map } = useMap();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["cog-bounds", sessionId, tifPath],
    queryFn: async () => {
      const { data } = await api.get<BoundsResponse>(
        `${BACKEND_URL}/cog/bounds`,
        {
          params: { url: tifPath },
        }
      );
      return data;
    },
    enabled: !!tifPath && !!BACKEND_URL, // only run when valid
    staleTime: 5 * 60 * 1000, // cache for 5 minutes
  });

  const bounds = data?.bounds?.every((v) => v !== null)
    ? (data!.bounds as [number, number, number, number])
    : undefined;

  useEffect(() => {
    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    if (fitOnLoad && map && bounds) {
      timeoutRef.current = setTimeout(() => {
        // Re-check map existence at timeout execution
        if (map) {
          map.fitBounds(
            [
              [bounds[0], bounds[1]], // SW
              [bounds[2], bounds[3]], // NE
            ],
            { padding: 40, duration: 500 }
          );
        }
      }, 210);
    }

    // Cleanup function to clear timeout on unmount or dependency change
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [fitOnLoad, map, bounds]);

  //  Skip rendering until bounds ready (prevents extra tile requests)
  if (!bounds || isLoading || isError) return null;
  const fullTileUrl = `${BACKEND_URL}/cog/tiles/WebMercatorQuad/{z}/{x}/{y}.png?url=${tifPath}`;

  return (
    <Source
      id={`cog_source_${safeId}`}
      type="raster"
      tiles={[fullTileUrl]}
      tileSize={256}
      minzoom={0}
      maxzoom={22}
      bounds={bounds}
    >
      <Layer id={`cog_layer_${safeId}`} type="raster" />
    </Source>
  );
};

export default RasterLayer;