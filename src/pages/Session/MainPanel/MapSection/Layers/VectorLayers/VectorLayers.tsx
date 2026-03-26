import {
  selectSelectedLayers,
  selectVectorLayers,
  selectVectorLayersMetadata,
  setVectorLayerMetadata,
} from "@/redux/slices/mapSlice";
import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import VectorLayer from "./VectorLayer";
import { useVectorTileSource } from "@/hooks/useVectorTileSource";

interface VectorLayerWrapperProps {
  assetId: string;
  layerIndex: number;
  useDynamicTiles: boolean;
}

const VectorLayerWrapper: React.FC<VectorLayerWrapperProps> = ({ assetId, layerIndex, useDynamicTiles }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);

  const { url: pmtilesUrl, metadata, isLoading } = useVectorTileSource(assetId, sessionId);

  // Single source of truth: resolve sourceLayer from fresh hook metadata.
  const pmtilesSourceLayer = metadata[0]?.layer_name || metadata[0]?.id || assetId;

  // Sync metadata to Redux whenever the hook returns data.
  useEffect(() => {
    if (metadata.length > 0 && !vectorLayersMetadata[assetId]) {
      dispatch(setVectorLayerMetadata({ assetId, metadata }));
    }
  }, [assetId, metadata, vectorLayersMetadata, dispatch]);

  if (isLoading || (!pmtilesUrl && !useDynamicTiles)) return null;

  const finalMetadata = vectorLayersMetadata[assetId] || metadata || [];

  const { url, sourceLayer } = useDynamicTiles
    ? {
        url: `${import.meta.env.VITE_API_BASE_URL}/visualizations/tiles/dynamic/${assetId}/{z}/{x}/{y}.pbf?session_id=${sessionId}`,
        sourceLayer: "default",
      }
    : { url: pmtilesUrl, sourceLayer: pmtilesSourceLayer };

  if (!url) return null;

  return (
    <VectorLayer
      key={`${assetId}-${useDynamicTiles ? "dynamic" : "pmtiles"}`}
      layerData={{ name: assetId, url, assetId }}
      layerIndex={layerIndex}
      metadata={finalMetadata}
      sourceLayer={sourceLayer}
    />
  );
};

interface VectorLayersProps {
  useDynamicTiles?: boolean;
}

const VectorLayers: React.FC<VectorLayersProps> = ({ useDynamicTiles = false }) => {
  const selectedLayers = useSelector(selectSelectedLayers);
  const vectorLayers = useSelector(selectVectorLayers);

  return (
    <>
      {vectorLayers.map((layer) => {
        const layerIndex = selectedLayers.findIndex(
          (l) => l.assetId === layer.assetId
        );
        if (layerIndex === -1 || !layer.assetId) return null;

        return (
          <VectorLayerWrapper
            key={layer.assetId}
            assetId={layer.assetId}
            layerIndex={layerIndex}
            useDynamicTiles={useDynamicTiles}
          />
        );
      })}
    </>
  );
};

export default VectorLayers;
