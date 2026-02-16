import { useVectorTileSource } from "@/hooks/useVectorTileSource";
import { Layer, Source } from "@vis.gl/react-maplibre";
import React from "react";
import { useParams } from "react-router-dom";

interface ThematicLayerProps {
  layer: any;
}

const ThematicLayer: React.FC<ThematicLayerProps> = ({ layer }) => {
  const { mapConfig } = layer;
  const { id: sessionId } = useParams<{ id: string }>();

  if (!mapConfig?.dataset) return null;

  const { id, maplibre } = mapConfig;
  const assetId = mapConfig.assetId || mapConfig.asset_id;
  const filename = mapConfig.dataset;

  // Use the centralized hook for tile access and URL construction
  // Supports assetId with filename fallback for legacy thematic maps
  const { url, isLoading } = useVectorTileSource(assetId, sessionId, filename);

  if (isLoading || !url) return null;

  // Thematic layers always use the fresh URL from the hook, 
  // ensuring tokens are valid and dedicated servers are used.
  const finalTiles = [url];

  return (
    <Source id={id} type="vector" tiles={finalTiles} scheme="xyz">
      {maplibre?.layers?.map((mlLayer: any) => {
        return (
          <Layer
            key={mlLayer.id}
            id={mlLayer.id}
            type={mlLayer.type}
            source={id}
            source-layer={mlLayer["source-layer"]}
            paint={mlLayer.paint}
          />
        );
      })}
    </Source>
  );
};

export default ThematicLayer;
