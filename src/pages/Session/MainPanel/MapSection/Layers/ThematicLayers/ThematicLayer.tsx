import api from "@/axios/Axios";
import { useTileServerUnavailable } from "@/hooks/useTileServerUnavailable";
import { getTileBaseUrl } from "@/utils/tileServer";
import { Layer, Source } from "@vis.gl/react-maplibre";
import { useQuery } from "@tanstack/react-query";
import React from "react";
import { useParams } from "react-router-dom";

interface ThematicLayerProps {
  layer: any;
}

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  const { mapConfig } = layer;
  const { id: sessionId } = useParams<{ id: string }>();
  const handleTileServerUnavailable = useTileServerUnavailable();

  if (!mapConfig?.dataset) return null;

  const { id, maplibre } = mapConfig;

  const { data: tileAccess } = useQuery({
    queryKey: ["thematic-tile", sessionId, mapConfig.asset_id || mapConfig.dataset],
    queryFn: async () => {
      const params: any = { session_id: sessionId, type: "pmtiles" };
      if (mapConfig.asset_id) {
        params.asset_id = mapConfig.asset_id;
      } else {
        params.filename = mapConfig.dataset;
      }

      const res = await api.get("/visualizations/tiles/access", {
        params,
      });
      return res.data as { token: string };
    },
    onError: (err: unknown) => {
      handleTileServerUnavailable(err);
    },
    enabled: !!sessionId && !!mapConfig?.dataset,
    staleTime: 10 * 60 * 1000,
  });

  if (!tileAccess?.token) return null;

  const baseUrl = getTileBaseUrl().replace(/\/$/, "");
  const fullUrl = `pmtiles://${baseUrl}/pmtiles?token=${encodeURIComponent(tileAccess.token)}`;

  return (
    <Source id={id} type="vector" url={fullUrl}>
      {maplibre?.layers?.map((mlLayer: any) => {
        return (
          <Layer
            key={mlLayer.id}
            id={mlLayer.id}
            type={mlLayer.type}
            source={id}
            source-layer={mlLayer["source-layer"]} // ✅ REQUIRED
            paint={mlLayer.paint}
          />
        );
      })}
    </Source>
  );
};

export default ThematicLayer;
