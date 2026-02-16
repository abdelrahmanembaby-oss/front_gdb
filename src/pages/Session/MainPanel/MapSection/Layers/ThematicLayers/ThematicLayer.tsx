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
      const params: any = { session_id: sessionId, type: "pbf" };
      if (mapConfig.asset_id) {
        params.asset_id = mapConfig.asset_id;
      } else {
        params.filename = mapConfig.dataset;
      }

      const res = await api.get("/visualizations/tiles/access", {
        params,
      });
      return res.data as { token: string; url?: string };
    },
    onError: (err: unknown) => {
      handleTileServerUnavailable(err);
    },
    enabled: !!sessionId && !!mapConfig?.dataset,
    staleTime: 10 * 60 * 1000,
  });

  if (!tileAccess?.token) return null;

  // Use the tiles defined in the config if available (Modern Dynamic path)
  // Otherwise fallback to the token-based proxy URL (Legacy Static path)
  const sourceId = Object.keys(maplibre?.sources || {})[0] || id;
  const configTiles = maplibre?.sources?.[sourceId]?.tiles;
  
  const tileBase = tileAccess.url || getTileBaseUrl().replace(/\/$/, "");
  const fallbackUrl = `${tileBase.replace(/\/$/, "")}/vector/{z}/{x}/{y}.pbf?token=${tileAccess.token}`;
  
  const finalTiles = configTiles || [fallbackUrl];

  return (
    <Source id={id} type="vector" tiles={finalTiles} scheme="xyz">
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
