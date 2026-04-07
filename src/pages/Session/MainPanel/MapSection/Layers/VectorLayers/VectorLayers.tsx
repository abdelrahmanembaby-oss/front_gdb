import {
  selectSelectedLayers,
  selectVectorLayers,
  selectVectorLayersMetadata,
  setVectorLayerMetadata,
  setVectorSourceLoading,
} from "@/redux/slices/mapSlice";
import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import VectorLayer from "./VectorLayer";
import { useVectorTileSource } from "@/hooks/useVectorTileSource";

interface VectorLayerWrapperProps {
  assetId: string;
  layerIndex: number;
}

const VectorLayerWrapper: React.FC<VectorLayerWrapperProps> = ({ assetId, layerIndex }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);

  const { url: pmtilesUrl, metadata, isLoading } = useVectorTileSource(assetId, sessionId);

  // Single source of truth: resolve sourceLayer from fresh hook metadata.
  const pmtilesSourceLayer = metadata[0]?.layer_name || metadata[0]?.id || assetId;

  // Propagate token-fetch loading state to Redux so MapDrawer can show a spinner
  // even before any MapLibre sources exist (TileServiceWarmupMonitor can't fire yet).
  useEffect(() => {
    dispatch(setVectorSourceLoading({ assetId, isLoading }));
    return () => {
      dispatch(setVectorSourceLoading({ assetId, isLoading: false }));
    };
  }, [assetId, isLoading, dispatch]);

  // Sync metadata to Redux whenever the hook returns data.
  useEffect(() => {
    if (metadata.length > 0 && !vectorLayersMetadata[assetId]) {
      dispatch(setVectorLayerMetadata({ assetId, metadata }));
    }
  }, [assetId, metadata, vectorLayersMetadata, dispatch]);

  if (isLoading || !pmtilesUrl) return null;

  const finalMetadata = vectorLayersMetadata[assetId] || metadata || [];

  return (
    <VectorLayer
      key={`${assetId}-pmtiles`}
      layerData={{ name: assetId, url: pmtilesUrl, assetId }}
      layerIndex={layerIndex}
      metadata={finalMetadata}
      sourceLayer={pmtilesSourceLayer}
    />
  );
};

const VectorLayers: React.FC = () => {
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
          />
        );
      })}
    </>
  );
};

export default VectorLayers;
