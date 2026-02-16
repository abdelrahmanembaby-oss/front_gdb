import api from "@/axios/Axios";
import {
  selectSelectedLayers,
  selectVectorLayersMetadata,
} from "@/redux/slices/mapSlice";
import { useQueries } from "@tanstack/react-query";
import React from "react";
import { useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import VectorLayer from "./VectorLayer";
import { LayerType } from "@/constants/layerTypes";
import { config } from "@/config/config";

interface VectorData {
  name: string;
  url: string;
  assetId?: string;
}

const VectorLayers: React.FC = () => {
  const selectedLayers = useSelector(selectSelectedLayers);
  const vectorLayersMetadata = useSelector(selectVectorLayersMetadata);
  const dynamicLayers = selectedLayers.filter(
    (l) => l.layerType === LayerType.VECTOR
  );
  const { id: sessionId } = useParams<{ id: string }>();

  const dynamicVectorQueries = useQueries({
    queries: dynamicLayers.map((layer) => ({
      queryKey: ["dynamic-vector", layer.assetId, sessionId],
      queryFn: async () => {
        if (!layer.assetId) return null;

        // 1. Get tile access token (same pattern as PBF / COG)
        const { data: tokenData } = await api.get(
          `/visualizations/tiles/access?asset_id=${layer.assetId}&type=geoparquet&session_id=${sessionId}`
        );

        // 2. Construct the dynamic MVT tile URL
        const tileBase =
          tokenData.url ||
          `${config.apiBaseUrl.replace(/\/$/, "")}/visualizations/tiles/dynamic`;
        const mvtUrl = `${tileBase.replace(/\/$/, "")}/${layer.assetId}/{z}/{x}/{y}.pbf?session_id=${tokenData.token}`;

        return {
          name: layer.assetId,
          url: mvtUrl,
          assetId: layer.assetId,
        };
      },
      enabled: !!sessionId && !!layer.assetId,
      staleTime: 20 * 60 * 1000,
    })),
  });

  const vectorData = dynamicVectorQueries
    .map((q) => q.data)
    .filter(
      (d): d is VectorData =>
        d !== null && d !== undefined && typeof d.url === "string" && d.url !== ""
    );

  return (
    <>
      {vectorData.map((layerData) => {
        const layerIndex = selectedLayers.findIndex(
          (l) => l.assetId === layerData.assetId
        );
        if (layerIndex === -1) return null;

        const metadata = vectorLayersMetadata[layerData.assetId || ""] || [];
        return (
          <VectorLayer
            key={layerData.assetId}
            layerData={layerData}
            layerIndex={layerIndex}
            metadata={metadata}
          />
        );
      })}
    </>
  );
};

export default VectorLayers;
