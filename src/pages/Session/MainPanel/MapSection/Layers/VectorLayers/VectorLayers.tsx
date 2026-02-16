import {
  selectSelectedLayers,
  selectVectorLayersMetadata,
} from "@/redux/slices/mapSlice";
import React from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import VectorLayer from "./VectorLayer";
import { LayerType } from "@/constants/layerTypes";
import { useVectorTileSource } from "@/hooks/useVectorTileSource";

interface VectorLayerWrapperProps {
  assetId: string;
  layerIndex: number;
}

const VectorLayerWrapper: React.FC<VectorLayerWrapperProps> = ({ assetId, layerIndex }) => {
  const { id: sessionId } = useParams<{ id: string }>();
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);
  
  const { url, metadata, isLoading } = useVectorTileSource(assetId, sessionId);

  if (isLoading || !url) return null;

  // Use the merged metadata from Redux (hook handles the dispatch)
  const finalMetadata = vectorLayersMetadata[assetId] || metadata || [];

  return (
    <VectorLayer
      key={assetId}
      layerData={{ name: assetId, url, assetId }}
      layerIndex={layerIndex}
      metadata={finalMetadata}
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
