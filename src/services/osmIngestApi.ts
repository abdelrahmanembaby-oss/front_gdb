import api from "../axios/Axios";
import type { BoundingBox } from "../types/osm";

export interface OsmIngestParams {
  sessionId: string;
  bbox: BoundingBox;
  layerName: string;
  geojsonData: GeoJSON.FeatureCollection;
}

export interface OsmIngestResult {
  asset_id: string;
  status: string;
  message: string;
}

/**
 * Send OSM GeoJSON data to the backend for conversion to GeoParquet
 * and registration as an Asset in the user's session.
 */
export async function ingestOsmLayer(params: OsmIngestParams): Promise<OsmIngestResult> {
  const { data } = await api.post<OsmIngestResult>("/osm/ingest", {
    session_id: params.sessionId,
    layer_name: params.layerName,
    bbox: params.bbox,
    geojson_data: params.geojsonData,
  });
  return data;
}
