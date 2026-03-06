import {
  selectSelectedLayers,
  selectVectorLayersMetadata,
  setVectorLayerMetadata,
} from "@/redux/slices/mapSlice";
import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import VectorLayer from "./VectorLayer";
import { LayerType } from "@/constants/layerTypes";
import { useVectorTileSource } from "@/hooks/useVectorTileSource";
import { useLogicalLayerData } from "../../hooks/useLogicalLayerData";

interface VectorLayerWrapperProps {
  assetId: string;
  layerIndex: number;
}

const VectorLayerWrapper: React.FC<VectorLayerWrapperProps> = ({ assetId, layerIndex }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const dispatch = useDispatch();
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);

  const { url, metadata, isLoading } = useVectorTileSource(assetId, sessionId);

  // Single source of truth: resolve sourceLayer from fresh hook metadata so
  // useLogicalLayerData and VectorLayer always agree on which tile layer to target.
  const sourceLayer = metadata[0]?.layer_name || metadata[0]?.id || assetId;

  useLogicalLayerData(assetId, sourceLayer, metadata);

  // Sync metadata to Redux whenever the hook returns data — including React Query
  // cache hits where the queryFn doesn't re-run and the dispatch inside it is skipped.
  // This ensures vectorLayersMetadata is always populated for zoom-to-layer to work.
  useEffect(() => {
    if (metadata.length > 0 && !vectorLayersMetadata[assetId]) {
      dispatch(setVectorLayerMetadata({ assetId, metadata }));
    }
  }, [assetId, metadata, vectorLayersMetadata, dispatch]);

  if (isLoading || !url) return null;

  const finalMetadata = vectorLayersMetadata[assetId] || metadata || [];

  return (
    <VectorLayer
      key={assetId}
      layerData={{ name: assetId, url, assetId }}
      layerIndex={layerIndex}
      metadata={finalMetadata}
      sourceLayer={sourceLayer}
    />
  );
};

const VectorLayers: React.FC = () => {
  const selectedLayers = useSelector(selectSelectedLayers);
  const vectorLayers = selectedLayers.filter((l) => l.layerType === LayerType.VECTOR);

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
